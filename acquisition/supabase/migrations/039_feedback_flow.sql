-- Retours produits : choix du produit dans un formulaire WhatsApp (Flow) publié, un seul écran avec menu déroulant
-- (plutôt que famille puis produit en deux listes). flow_id = identifiant Meta du Flow, écran d'arrivée flow_screen.
alter table relances add column if not exists flow_id text;
alter table relances add column if not exists flow_screen text;
