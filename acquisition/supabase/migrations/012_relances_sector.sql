-- Deux circuits séparés :
--   prospection : lien d'invitation, question de secteur, test A/B, invitations en cascade ;
--   relance     : lien unique préparé par le fondateur pour un compte (UTMB, Accor Arena…),
--                 démo puis campagne déjà rédigée pour son public, contact direct.
create table if not exists relances (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                 -- dans le lien : /r/CODE
  org text not null,                         -- organisation (UTMB, Accor Arena…)
  first_name text not null,                  -- la personne relancée
  role text,
  phone text,                                -- facultatif : pour lui envoyer le lien depuis le CRM
  audience text not null,                    -- à qui il ferait passer la campagne (bénévoles, invités VIP…)
  context text,                              -- ce que l'on sait du compte (n'est jamais montré tel quel)
  moment_question text not null,             -- la question du moment pour sa démo
  campaign_title text not null,
  campaign_subject text not null,
  campaign_register text not null default 'vous' check (campaign_register in ('tu','vous')),
  campaign_question text not null,
  opened_at timestamptz,                     -- première ouverture du lien
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table relances enable row level security;

alter table members add column if not exists track text not null default 'prospection' check (track in ('prospection','relance'));
alter table members add column if not exists relance_id uuid references relances(id) on delete set null;
alter table members add column if not exists sector text check (sector in ('client','collaborateurs','direction','autre'));
alter table members drop constraint if exists members_state_check;
alter table members add constraint members_state_check check (state in ('awaiting_sector','awaiting_experience','awaiting_blindspot','awaiting_projection','experienced','awaiting_campaign_topic','in_scenario','awaiting_demo_feedback'));
