-- Démo générique : aucun prénom, aucun nom d'organisation ni de fondateur dans les messages ;
-- synthèse courte, campagne à 3 personnes maximum, « Contacter un capitaine LEMO » par e-mail,
-- et un seul message de fin si la personne continue d'écrire (pour ne pas consommer de crédits).
alter table relances add column if not exists generic boolean not null default false;
