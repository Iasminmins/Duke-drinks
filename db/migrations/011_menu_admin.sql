begin;
alter table estabelecimento
  add column if not exists abas_ocultas_admin text[] not null default '{}';
commit;
