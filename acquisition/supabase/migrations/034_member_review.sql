-- Avis mis au propre par LEMO (les mots de la personne, sans rien changer sur le fond), et le lien de la page
-- « Copier mon avis et ouvrir Google ».
alter table members add column if not exists review_text text;
alter table members add column if not exists review_token text unique;
