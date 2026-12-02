-- Relance « scénario sur mesure » : le prospect vit l'expérience de SON public (ex : un invité VIP en loge),
-- guidé par l'assistant de la marque, étape par étape (dernières infos, question pendant, question le lendemain),
-- puis voit ce que la marque aurait capté et donne son avis. Réglé dans le CRM (onglet Scénario), avec l'IA.
alter table relances add column if not exists mode text not null default 'classic';
alter table relances drop constraint if exists relances_mode_check;
alter table relances add constraint relances_mode_check check (mode in ('classic','scenario','guided'));
alter table relances add column if not exists persona text;              -- « l'assistant de la Plenitude Arena »
alter table relances add column if not exists scenario_brief text;       -- ce que le fondateur sait de l'expérience à simuler
alter table relances add column if not exists scenario jsonb not null default '[]'::jsonb; -- [{when, kind:'message'|'question', text}]
alter table relances add column if not exists scenario_questions jsonb not null default '[]'::jsonb; -- ce que l'IA demande au fondateur
alter table relances add column if not exists scenario_ready boolean not null default false; -- validé : « c'est en route »

alter table members add column if not exists scenario_step int;
alter table members add column if not exists scenario_answers jsonb;
alter table members drop constraint if exists members_state_check;
alter table members add constraint members_state_check check (state in ('awaiting_sector','awaiting_experience','awaiting_blindspot','awaiting_projection','experienced','awaiting_campaign_topic','in_scenario','awaiting_demo_feedback'));
