-- Accès supplémentaires au CRM d'une entreprise (ex. un compte d'équipe), en plus de l'admin principal.
create table if not exists company_logins (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);
