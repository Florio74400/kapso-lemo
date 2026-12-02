-- Démo générique : personnes aux invitations illimitées (équipe LEMO, ambassadeurs), gérées depuis le CRM.
-- Les personnes qu'elles invitent n'ont que 3 invitations.
create table if not exists unlimited_inviters (
  phone text primary key,
  name text not null,
  created_at timestamptz not null default now()
);
