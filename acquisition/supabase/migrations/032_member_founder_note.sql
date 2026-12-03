-- Prospection : infos ajoutées par Florio sur une personne (qui l'envoie, son environnement, pourquoi, comment).
alter table members add column if not exists founder_note text;
alter table members add column if not exists founder_note_at timestamptz;
