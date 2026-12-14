-- Relance « retours produits » (ex. testeurs Simond) : après chaque retour (texte, photo, vocal), une liste déroulante
-- pour choisir le produit ; le choix range le retour, sans autre message. Produits : [{id, title, description}].
alter table relances add column if not exists feedback_mode boolean not null default false;
alter table relances add column if not exists products jsonb not null default '[]'::jsonb;
