-- Démo « mise en situation » (ex : Accor Arena) : la page du lien explique le dispositif en quelques lignes
-- avant de faire vivre l'expérience ; message WhatsApp prérempli et fin « Sans LEMO / Avec LEMO » propres au compte.
alter table relances add column if not exists landing_title text;   -- « Bonjour Maximilien, prenez la place d'un invité d'EDF. »
alter table relances add column if not exists landing_lines text;   -- une ligne par étape du dispositif
alter table relances add column if not exists landing_button text;  -- « Recevoir les dernières infos »
alter table relances add column if not exists wa_message text;      -- message prérempli, sans le code (ajouté automatiquement)
alter table relances add column if not exists outro text;           -- fin : ce que la marque capte, sans LEMO / avec LEMO
