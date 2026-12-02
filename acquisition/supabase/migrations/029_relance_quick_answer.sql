-- Relance guidée : bouton « Réponse rapide » sous la question d'ouverture. LEMO envoie une réponse type complète
-- (celle d'un membre du public), puis la synthèse directement, sans relance.
alter table relances add column if not exists quick_answer text;
