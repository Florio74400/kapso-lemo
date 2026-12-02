-- Suivi par lien : chaque visite, prénom saisi et arrivée sur WhatsApp garde le code de la personne dont c'est le lien
-- (vide = lien principal). Lien court (demo.lemohq.com/1) pour un membre de l'équipe, géré dans « Illimités ».
alter table relance_events add column if not exists source text;
alter table unlimited_inviters add column if not exists short_link text unique;
