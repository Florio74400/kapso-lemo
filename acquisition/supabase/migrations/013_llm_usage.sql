-- Suivi des coûts : chaque appel à l'API Claude, avec ses jetons et son coût (micro-dollars).
create table if not exists llm_usage (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  purpose text not null,                     -- relance, analyse de la démo, campagne…
  model text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,      -- réflexion comprise (facturée comme sortie)
  cache_read_tokens int not null default 0,
  cache_write_tokens int not null default 0,
  cost_micro_usd bigint not null default 0   -- 1 000 000 = 1 $
);
alter table llm_usage enable row level security;
create index if not exists llm_usage_created on llm_usage (created_at);
