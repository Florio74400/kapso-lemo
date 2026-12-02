-- Démo générique sans code visible dans le message WhatsApp : la page note qui invite (prénom saisi + code de l'invitant),
-- et LEMO retrouve l'invitant quand le message « Bonjour LEMO, c'est <prénom>. Je souhaite tester… » arrive.
create table if not exists pending_invites (
  id uuid primary key default gen_random_uuid(),
  relance_id uuid references relances(id) on delete cascade,
  inviter_code text not null,
  name_norm text not null,
  created_at timestamptz not null default now()
);
create index if not exists pending_invites_name_idx on pending_invites(name_norm, created_at desc);
