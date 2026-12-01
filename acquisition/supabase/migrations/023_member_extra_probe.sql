-- Démo générique : une relance de plus si le récit reste trop court (au lieu d'analyser un exemple).
alter table members add column if not exists extra_probe boolean not null default false;
