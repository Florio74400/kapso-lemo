-- Retours produits (liste simple) : message envoyé après le choix du produit (vide = rien), et texte du bouton de la liste.
alter table relances add column if not exists choice_ack text;
alter table relances add column if not exists list_button text;
