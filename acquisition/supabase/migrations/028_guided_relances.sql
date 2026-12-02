-- Relances « guidées » : le parcours Prospection (accueil, question ouverte, dernière question si besoin, synthèse, fin),
-- personnalisé pour un compte : contexte (pain), question d'ouverture (moment_question), objectif d'enquête,
-- dernière question fixe, situation type si les réponses sont trop courtes, et message « voilà aussi ce qu'on peut faire » (outro).
alter table relances add column if not exists objective text;
alter table relances add column if not exists last_question text;
alter table relances add column if not exists example_story text;
alter table relances drop constraint if exists relances_mode_check;
alter table relances add constraint relances_mode_check check (mode in ('classic','scenario','guided'));
-- La page note le prénom saisi pour chaque démo (avec ou sans invitant) : le message WhatsApp n'a plus de code.
alter table pending_invites alter column inviter_code drop not null;
