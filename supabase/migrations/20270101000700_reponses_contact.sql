-- Réponses aux messages de contact, envoyées depuis l'administration.
-- Une ligne par réponse réellement acceptée par le service d'e-mails (jamais de réponse simulée).
-- Historique en ajout seul : ni modification ni suppression directe ; les réponses disparaissent
-- avec le message de contact auquel elles se rattachent.
create table if not exists public.contact_replies (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.contact_messages (id) on delete cascade,
  admin_id uuid default auth.uid() references public.profiles (id) on delete set null,
  to_email text not null check (char_length(to_email) <= 200),
  from_email text not null check (char_length(from_email) <= 200),
  subject text not null check (char_length(subject) between 2 and 200),
  body text not null check (char_length(body) between 2 and 12000),
  -- Signature utilisée (nom, fonction, téléphone) : reprise automatiquement à la réponse suivante
  signature jsonb not null default '{}'::jsonb check (jsonb_typeof(signature) = 'object'),
  -- Identifiant de l'e-mail chez le prestataire (suivi de la remise)
  provider_id text check (char_length(provider_id) <= 120),
  created_at timestamptz not null default now()
);

create index if not exists contact_replies_message_idx on public.contact_replies (message_id, created_at);
create index if not exists contact_replies_admin_idx on public.contact_replies (admin_id) where admin_id is not null;

alter table public.contact_replies enable row level security;

create policy "réponses contact : lecture par l'administration" on public.contact_replies for select to authenticated
  using ((select public.is_admin()));
create policy "réponses contact : envoi par l'administration" on public.contact_replies for insert to authenticated
  with check ((select public.is_admin()) and admin_id = (select auth.uid()));

revoke update, delete, truncate on public.contact_replies from anon, authenticated;
revoke all on public.contact_replies from anon;
