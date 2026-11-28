-- Relances : la douleur du prospect, lue par l'IA pendant toute sa démo (relance, synthèse, retours de sa campagne),
-- et la phrase qui relie la campagne préparée à cette douleur. « context » reste une note interne.
alter table relances add column if not exists pain text;
alter table relances add column if not exists campaign_pitch text;
