-- Journal des sauvegardes automatiques de la base.
-- Une ligne est ajoutée par la tâche GitHub « Sauvegarde de la base » (.github/workflows/sauvegarde.yml)
-- après chaque sauvegarde chiffrée réussie. La tâche du matin alerte les administrateurs si la
-- dernière sauvegarde date de plus de 30 heures ; la page d'administration affiche la dernière.
create table if not exists public.backup_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  archive text not null check (char_length(archive) between 1 and 120),
  size_bytes bigint not null check (size_bytes > 0)
);
create index if not exists backup_runs_ran_at_idx on public.backup_runs (ran_at desc);

alter table public.backup_runs enable row level security;
-- Lecture réservée aux administrateurs ; aucune écriture possible depuis l'application
-- (la tâche de sauvegarde écrit avec le rôle propriétaire de la base).
create policy "sauvegardes : lecture administrateur" on public.backup_runs for select to authenticated
  using ((select public.is_admin()));
revoke insert, update, delete, truncate on public.backup_runs from anon, authenticated;
revoke select on public.backup_runs from anon;
