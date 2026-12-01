-- Plafond de réponses propre à une campagne (démo générique : 3), distinct des invitations de la personne (5).
alter table campaigns add column if not exists max_responses int;
