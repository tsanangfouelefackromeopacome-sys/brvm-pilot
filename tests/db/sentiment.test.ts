/**
 * Sentiment des investisseurs, contre la base Supabase LOCALE :
 * - chacun ne voit et ne modifie que son avis ; seul le total est lisible par tous les membres ;
 * - un avis par membre et par action ; la date est fixée par la base.
 * Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
type Db = SupabaseClient<Database>;

describe.skipIf(!isLocal || !publishableKey || !secretKey)(
  "Sentiment des investisseurs (base locale)",
  () => {
    const service: Db = createClient<Database>(url, secretKey, options);
    const suffix = Math.random().toString(36).slice(2, 10);
    const members: { id: string; client: Db }[] = [];
    let securityId = "";

    async function member(label: string) {
      const email = `avis-${label}-${suffix}@exemple.test`;
      const password = `Avis-${suffix}-Test2026`;
      const { data, error } = await service.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: `Test ${label}` },
      });
      if (error || !data.user) throw error ?? new Error("compte de test");
      const client = createClient<Database>(url, publishableKey, options);
      await client.auth.signInWithPassword({ email, password });
      members.push({ id: data.user.id, client });
    }

    beforeAll(async () => {
      await member("a");
      await member("b");
      const { data } = await service
        .from("securities")
        .select("id")
        .order("symbol")
        .limit(1)
        .single();
      securityId = data!.id;
    });

    afterAll(async () => {
      for (const m of members) await service.auth.admin.deleteUser(m.id);
    });

    it("chacun ne voit que son avis ; le total compte tous les avis récents", async () => {
      const [a, b] = members;
      const before = (
        await a.client.rpc("stock_sentiment", { p_security: securityId })
      ).data![0];
      expect(
        (
          await a.client
            .from("stock_sentiments")
            .insert({ security_id: securityId, opinion: "achat" })
        ).error,
      ).toBeNull();
      expect(
        (
          await b.client
            .from("stock_sentiments")
            .insert({ security_id: securityId, opinion: "vente" })
        ).error,
      ).toBeNull();
      // Un seul avis par membre et par action
      expect(
        (
          await a.client
            .from("stock_sentiments")
            .insert({ security_id: securityId, opinion: "vente" })
        ).error?.code,
      ).toBe("23505");

      expect(
        (await a.client.from("stock_sentiments").select("user_id, opinion"))
          .data,
      ).toEqual([{ user_id: a.id, opinion: "achat" }]);
      // Pas d'écriture au nom d'un autre, pas de modification ni de suppression de son avis
      expect(
        (
          await b.client
            .from("stock_sentiments")
            .insert({
              user_id: a.id,
              security_id: securityId,
              opinion: "vente",
            })
        ).error,
      ).not.toBeNull();
      expect(
        (
          await b.client
            .from("stock_sentiments")
            .update({ opinion: "conserver" })
            .eq("user_id", a.id)
            .select("opinion")
        ).data ?? [],
      ).toEqual([]);
      expect(
        (
          await b.client
            .from("stock_sentiments")
            .delete({ count: "exact" })
            .eq("user_id", a.id)
        ).count ?? 0,
      ).toBe(0);

      const after = (
        await b.client.rpc("stock_sentiment", { p_security: securityId })
      ).data![0];
      expect(after.achat - before.achat).toBe(1);
      expect(after.vente - before.vente).toBe(1);

      // Date fixée par la base : un avis antidaté ou prolongé est ramené à maintenant
      await a.client
        .from("stock_sentiments")
        .update({ opinion: "conserver", updated_at: "2020-01-01T00:00:00Z" })
        .eq("user_id", a.id);
      const { data: own } = await a.client
        .from("stock_sentiments")
        .select("opinion, updated_at")
        .maybeSingle();
      expect(own?.opinion).toBe("conserver");
      expect(Date.now() - Date.parse(own!.updated_at)).toBeLessThan(60_000);

      // Visiteur non connecté : ni avis, ni total
      const anon = createClient<Database>(url, publishableKey, options);
      expect(
        (await anon.from("stock_sentiments").select("opinion")).data ?? [],
      ).toEqual([]);
      expect(
        (await anon.rpc("stock_sentiment", { p_security: securityId })).error,
      ).not.toBeNull();
    });
  },
);
