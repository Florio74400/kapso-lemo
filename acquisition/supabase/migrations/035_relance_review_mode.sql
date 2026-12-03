-- Relance guidée « avis » : deux portes dès l'arrivée, noter en 1 clic (lien Google direct) ou dicter son avis
-- (LEMO le met au propre, un bouton le copie et ouvre Google).
alter table relances add column if not exists review_mode boolean not null default false;
