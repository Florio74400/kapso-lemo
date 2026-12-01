-- Scénario qui se termine sur un simple merci (pas de synthèse « Ce que … a capté ») :
-- la dernière réponse est l'avis du prospect sur la démo.
alter table relances add column if not exists silent_end boolean not null default false;
