-- Ski test grand public (ZAG, journées de test à Chamonix) : une fiche par paire testée.
-- Le skieur accepte d'être recontacté (opt-in du QR code) : son numéro est gardé en clair pour le magasin.
create table if not exists ski_tests (
  id uuid primary key default gen_random_uuid(),
  phone text,
  phone_hash text not null,
  name text,
  ski text not null,
  length int,
  level text,
  height_label text,
  height_cm int,
  state text not null default 'awaiting_level',
  feedback text,
  analysis jsonb,
  reco_length int,
  booked boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ski_tests_phone_idx on ski_tests (phone_hash, updated_at desc);
