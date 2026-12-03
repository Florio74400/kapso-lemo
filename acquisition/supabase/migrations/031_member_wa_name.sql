-- Nom du profil WhatsApp de la personne (souvent prénom et nom), affiché dans le CRM à côté du prénom saisi.
alter table members add column if not exists wa_name text;
