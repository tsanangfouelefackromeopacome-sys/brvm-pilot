import type { Metadata } from "next";
import { Search } from "lucide-react";
import { GrantAccessButton } from "@/components/admin/grant-access-button";
import { TemporaryPasswordButton } from "@/components/admin/temporary-password-button";
import { UserRoleControl } from "@/components/admin/user-role-control";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { Pagination } from "@/components/common/pagination";
import { NativeSelect } from "@/components/forms/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { setUserSuspendedAction } from "@/server/actions/admin/users";
import { isPaidPlanCode, PAID_PLAN_CODES } from "@/lib/payments/plans";

export const metadata: Metadata = { title: "Utilisateurs · Administration" };

const PAGE_SIZE = 25;
const FILTERS = ["gratuit", "premium", "administrateur", "suspendu"];

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; page?: string }> }) {
  const { user: me } = await requireAdmin();
  const sp = await searchParams;
  const search = (sp.q ?? "").trim().slice(0, 80);
  const role = sp.role && FILTERS.includes(sp.role) ? sp.role : undefined;
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  const supabase = await createClient();
  const { data: users, error } = await supabase.rpc("admin_list_users", {
    p_search: search || undefined,
    p_role: role,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  const total = Number(users?.[0]?.total_count ?? 0);
  const { data: paidPlans } = await supabase.from("subscription_plans").select("code, name").in("code", [...PAID_PLAN_CODES]).order("position");
  const planChoices = (paidPlans ?? []).flatMap((p) => (isPaidPlanCode(p.code) ? [{ code: p.code, name: p.name }] : []));
  const href = (p: number) => {
    const u = new URLSearchParams();
    if (search) u.set("q", search);
    if (role) u.set("role", role);
    if (p > 1) u.set("page", String(p));
    const q = u.toString();
    return `/admin/utilisateurs${q ? `?${q}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <form method="get" className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex-1 space-y-1 text-xs text-muted-foreground">
          Recherche
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input name="q" type="search" defaultValue={search} placeholder="Nom ou e-mail" className="h-10 pl-9" />
          </div>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Filtre
          <NativeSelect name="role" defaultValue={role ?? ""} className="w-full sm:w-48">
            <option value="">Tous les comptes</option>
            <option value="gratuit">Gratuit</option>
            <option value="premium">Premium attribué</option>
            <option value="administrateur">Administrateurs</option>
            <option value="suspendu">Suspendus</option>
          </NativeSelect>
        </label>
        <Button type="submit" variant="outline" className="h-10">
          Rechercher
        </Button>
      </form>

      {error ? (
        <p className="rounded-xl border border-negative/40 p-4 text-sm text-negative">Chargement des comptes impossible.</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {total} compte{total > 1 ? "s" : ""}. Le rôle « Premium (attribué) » donne l&apos;accès Premium sans paiement ; les abonnements payés sont gérés dans Paiements.
          </p>
          {users?.length ? (
            <ul className="divide-y rounded-xl border bg-card">
              {users.map((u) => {
                const isSelf = u.id === me.id;
                return (
                  <li key={u.id} className="flex flex-col gap-3 p-4 xl:flex-row xl:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate font-medium">{u.full_name || "Sans nom"}</p>
                        {isSelf && <Badge variant="outline">Vous</Badge>}
                        {u.suspended && (
                          <Badge variant="outline" className="border-negative/40 text-negative">
                            Suspendu
                          </Badge>
                        )}
                        {u.plan_name && (
                          <Badge variant="outline" className="border-gold/40 text-gold-text">
                            {u.plan_name} {u.premium_until ? `jusqu'au ${formatDate(u.premium_until)}` : "· sans limite"}
                          </Badge>
                        )}
                      </div>
                      <p className="truncate text-sm text-muted-foreground">{u.email}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {u.country ? `${u.country} · ` : ""}Inscrit le {formatDate(u.created_at)} · Dernière connexion : {formatDateTime(u.last_sign_in_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <UserRoleControl userId={u.id} role={u.role} email={u.email} isSelf={isSelf} />
                      {!isSelf && u.role !== "administrateur" && <GrantAccessButton userId={u.id} email={u.email} plans={planChoices} />}
                      {!isSelf && u.role !== "administrateur" && <TemporaryPasswordButton userId={u.id} email={u.email} />}
                      {!isSelf && (
                        <ConfirmActionButton
                          action={setUserSuspendedAction.bind(null, u.id, !u.suspended)}
                          label={u.suspended ? "Réactiver" : "Suspendre"}
                          destructive={!u.suspended}
                          confirmTitle={u.suspended ? "Réactiver ce compte ?" : "Suspendre ce compte ?"}
                          confirmText={
                            u.suspended
                              ? `${u.email} retrouvera l'accès à son espace.`
                              : `${u.email} ne pourra plus accéder à son espace tant que le compte est suspendu. Ses données sont conservées.`
                          }
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucun compte ne correspond à cette recherche.</p>
          )}
          <Pagination page={page} pages={Math.max(1, Math.ceil(total / PAGE_SIZE))} href={href} />
        </>
      )}
    </div>
  );
}
