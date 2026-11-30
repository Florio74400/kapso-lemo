-- Atelier : une démo sur mesure construite en conversation avec l'IA, juste après un rendez-vous.
-- Brouillon tant qu'elle n'est pas validée (le lien ne lance rien), et l'historique de la conversation.
alter table relances add column if not exists draft boolean not null default false;
alter table relances add column if not exists chat jsonb not null default '[]'::jsonb;
