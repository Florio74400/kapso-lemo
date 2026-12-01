-- Démo générique : la personne a demandé à être recontactée par la team LEMO.
alter table members add column if not exists wants_contact_at timestamptz;
