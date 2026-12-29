/**
 * Espèces du portefeuille, contre la base Supabase LOCALE :
 * - chacun ne voit, n'ajoute et ne supprime que ses mouvements, dans ses propres portefeuilles ;
 * - aucune modification directe, pas de date future, un seul solde de départ par portefeuille.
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
  "Espèces du portefeuille (base locale)",
  () => {
    const service: Db = createClient<Database>(url, secretKey, options);
    const suffix = Math.random().toString(36).slice(2, 10);
    const members: { id: string; client: Db; portfolioId: string }[] = [];

    async function member(label: string) {
      const email = `especes-${label}-${suffix}@exemple.test`;
      const password = `Especes-${suffix}-Test2026`;
      const { data, error } = await service.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: `Test ${label}` },
      });
      if (error || !data.user) throw error ?? new Error("compte de test");
      const client = createClient<Database>(url, publishableKey, options);
      await client.auth.signInWithPassword({ email, password });
      let { data: portfolio } = await client
        .from("portfolios")
        .select("id")
        .limit(1)
        .maybeSingle();
      if (!portfolio)
        ({ data: portfolio } = await client
          .from("portfolios")
          .insert({ name: "Test espèces" })
          .select("id")
          .single());
      members.push({ id: data.user.id, client, portfolioId: portfolio!.id });
    }

    beforeAll(async () => {
      await member("a");
      await member("b");
    });

    afterAll(async () => {
      for (const m of members) await service.auth.admin.deleteUser(m.id);
    });

    it("chacun ne voit, n'ajoute et ne supprime que ses mouvements", async () => {
      const [a, b] = members;
      const created = await a.client
        .from("cash_movements")
        .insert({
          portfolio_id: a.portfolioId,
          kind: "depot",
          movement_date: "2026-07-01",
          amount: 500000,
        })
        .select("id, user_id")
        .single();
      expect(created.error).toBeNull();
      expect(created.data!.user_id).toBe(a.id);

      expect((await b.client.from("cash_movements").select("id")).data).toEqual(
        [],
      );
      expect(
        (
          await b.client
            .from("cash_movements")
            .delete({ count: "exact" })
            .eq("id", created.data!.id)
        ).count ?? 0,
      ).toBe(0);
      // Pas d'écriture dans le portefeuille d'un autre, ni au nom d'un autre
      expect(
        (
          await b.client
            .from("cash_movements")
            .insert({
              portfolio_id: a.portfolioId,
              kind: "depot",
              movement_date: "2026-07-01",
              amount: 1,
            })
        ).error,
      ).not.toBeNull();
      expect(
        (
          await b.client
            .from("cash_movements")
            .insert({
              user_id: a.id,
              portfolio_id: b.portfolioId,
              kind: "depot",
              movement_date: "2026-07-01",
              amount: 1,
            })
        ).error,
      ).not.toBeNull();
      // Aucune modification directe
      const update = await a.client
        .from("cash_movements")
        .update({ amount: 1 })
        .eq("id", created.data!.id)
        .select("id");
      expect(update.error).not.toBeNull();
      // Visiteur non connecté : rien
      const anon = createClient<Database>(url, publishableKey, options);
      expect(
        (await anon.from("cash_movements").select("id")).data ?? [],
      ).toEqual([]);

      expect(
        (
          await a.client
            .from("cash_movements")
            .delete({ count: "exact" })
            .eq("id", created.data!.id)
        ).count,
      ).toBe(1);
    });

    it("refuse une date future, un montant nul hors solde de départ et un second solde de départ", async () => {
      const [a] = members;
      const future = new Date(Date.now() + 3 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      expect(
        (
          await a.client
            .from("cash_movements")
            .insert({
              portfolio_id: a.portfolioId,
              kind: "depot",
              movement_date: future,
              amount: 1000,
            })
        ).error?.code,
      ).toBe("P0001");
      expect(
        (
          await a.client
            .from("cash_movements")
            .insert({
              portfolio_id: a.portfolioId,
              kind: "retrait",
              movement_date: "2026-07-01",
              amount: 0,
            })
        ).error?.code,
      ).toBe("23514");
      expect(
        (
          await a.client
            .from("cash_movements")
            .insert({
              portfolio_id: a.portfolioId,
              kind: "solde_depart",
              movement_date: "2026-07-01",
              amount: 0,
            })
        ).error,
      ).toBeNull();
      expect(
        (
          await a.client
            .from("cash_movements")
            .insert({
              portfolio_id: a.portfolioId,
              kind: "solde_depart",
              movement_date: "2026-08-01",
              amount: 1000,
            })
        ).error?.code,
      ).toBe("23505");
    });
  },
);
