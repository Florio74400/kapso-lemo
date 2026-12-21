-- Deal en cours : une vignette par entreprise, rangée dans une colonne (à faire, en cours, terminé · à recontacter),
-- avec la liste des fonctionnalités à développer pour elle, chacune cochée quand elle est faite.
create table if not exists deals (
  id uuid primary key,
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  stage text not null default 'a_faire',
  position double precision not null default 0,
  note text,
  features jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists deals_company_idx on deals (company_id, stage, position);
-- Comme les autres tables : fermée à l'API publique de Supabase, seul le serveur y accède.
alter table deals enable row level security;
