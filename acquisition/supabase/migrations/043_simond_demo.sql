-- Démo plateforme Simond (T2 ajout d'un participant, T3 informer, T4 relance manuelle des inactifs).
-- Lignes fictives (demo=true) + participants ajoutés en direct ; envois uniquement par lien wa.me (WhatsApp perso).
create table if not exists simond_demo_participants (
  id uuid primary key default gen_random_uuid(),
  sid int,
  first_name text not null,
  last_name text not null,
  phone text,
  display_phone text,
  email text,
  grp text,
  demo boolean not null default false,
  invited_at timestamptz,
  accepted_at timestamptz,
  last_at timestamptz,
  answers int not null default 0,
  last_text text,
  relanced_at timestamptz,
  informed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists simond_demo_state (
  id int primary key,
  closed_at timestamptz
);
