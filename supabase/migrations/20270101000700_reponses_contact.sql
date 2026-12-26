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

-- Suggestion de réponse rédigée par l'assistant IA (relue et modifiée par l'administration avant tout envoi).
-- Écrite par le serveur (rôle de service à la réception du message, ou administrateur à la demande).
alter table public.contact_messages
  add column if not exists ai_suggestion text check (char_length(ai_suggestion) <= 8000),
  add column if not exists ai_suggested_at timestamptz;

-- Un visiteur ne peut pas fournir lui-même une « suggestion » avec son message
drop policy if exists "contact : envoi" on public.contact_messages;
create policy "contact : envoi" on public.contact_messages for insert to anon, authenticated
  with check (
    status = 'nouveau' and handled_by is null and handled_at is null
    and ai_suggestion is null and ai_suggested_at is null
    and (user_id is null or user_id = (select auth.uid()))
  );
