-- Mesure d'un lien de démo (/r/CODE) : visites de la page (robots exclus), prénom saisi ou bouton touché, arrivée sur WhatsApp.
create table if not exists relance_events (
  id bigserial primary key,
  relance_id uuid references relances(id) on delete cascade,
  kind text not null check (kind in ('view','continue','start')),
  device text,                     -- mobile ou ordinateur
  created_at timestamptz not null default now()
);
alter table relance_events enable row level security;
create index if not exists relance_events_rel on relance_events (relance_id, created_at);
