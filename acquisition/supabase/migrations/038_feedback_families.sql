-- Retours produits en deux étapes (famille puis produit), avec regroupement des messages :
-- feedback_wait_s = secondes de silence avant d'envoyer la liste (0 = tout de suite, après chaque message) ;
-- members.fb_batch = le retour en cours (messages reçus, famille choisie, liste envoyée à…).
alter table relances add column if not exists feedback_wait_s integer not null default 0;
alter table members add column if not exists fb_batch jsonb;
