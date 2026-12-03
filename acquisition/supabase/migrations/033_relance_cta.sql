-- Relance guidée : un bouton côté client à la fin du parcours (ex. « Laisser un avis Google »), envoyé à toutes
-- les personnes, avec en option leur propre message renvoyé tel quel pour le copier-coller.
alter table relances add column if not exists cta_text text;
alter table relances add column if not exists cta_label text;
alter table relances add column if not exists cta_url text;
alter table relances add column if not exists cta_echo boolean not null default false;
