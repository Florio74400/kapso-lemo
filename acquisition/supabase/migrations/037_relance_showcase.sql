-- Scénario à boutons affiché dans l'onglet « Tests personnalisés » (les anciens scénarios restent dans Relances).
alter table relances add column if not exists showcase boolean not null default false;
