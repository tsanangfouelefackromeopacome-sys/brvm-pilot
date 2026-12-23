import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Le compteur de notifications (protégé par RLS) part en même temps que la
  // vérification de la session : une attente réseau de moins à chaque page.
  const supabase = await createClient();
  // (les requêtes Supabase ne partent qu'à l'appel de then : Promise.resolve les lance)
  const unread = Promise.resolve(supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null));
  const { profile } = await requireUser();
  const { count } = await unread;

  return (
    <AppShell name={profile.full_name} email={profile.email} role={profile.role} unreadCount={count ?? 0}>
      {children}
    </AppShell>
  );
}
