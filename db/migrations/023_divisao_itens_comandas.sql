begin;

create table if not exists divisoes_itens (
  id text primary key default gen_random_uuid()::text,
  item_id text not null,
  criado_por text not null,
  criado_em timestamptz not null default now()
);
create table if not exists divisoes_itens_participantes (
  id text primary key default gen_random_uuid()::text,
  divisao_id text not null,
  comanda_id text not null,
  valor numeric(10,2) not null check (valor >= 0),
  parte smallint not null check (parte > 0),
  unique (divisao_id, comanda_id),
  unique (divisao_id, parte)
);

alter table divisoes_itens add column if not exists estabelecimento_id text not null default app_eid();
alter table divisoes_itens_participantes add column if not exists estabelecimento_id text not null default app_eid();

alter table divisoes_itens
  add constraint divisoes_itens_estab_id_uq unique (estabelecimento_id, id),
  add constraint divisoes_itens_estab_item_uq unique (estabelecimento_id, item_id),
  add constraint divisoes_itens_item_fk foreign key (estabelecimento_id, item_id)
    references itens_pedido (estabelecimento_id, id) on delete cascade,
  add constraint divisoes_itens_usuario_fk foreign key (estabelecimento_id, criado_por)
    references usuarios (estabelecimento_id, id);

alter table divisoes_itens_participantes
  add constraint divisoes_itens_part_estab_id_uq unique (estabelecimento_id, id),
  add constraint divisoes_itens_part_divisao_comanda_uq unique (estabelecimento_id, divisao_id, comanda_id),
  add constraint divisoes_itens_part_divisao_parte_uq unique (estabelecimento_id, divisao_id, parte),
  add constraint divisoes_itens_part_divisao_fk foreign key (estabelecimento_id, divisao_id)
    references divisoes_itens (estabelecimento_id, id) on delete cascade,
  add constraint divisoes_itens_part_comanda_fk foreign key (estabelecimento_id, comanda_id)
    references comandas (estabelecimento_id, id) on delete cascade;

create index divisoes_itens_part_comanda_idx on divisoes_itens_participantes (estabelecimento_id, comanda_id);

alter table divisoes_itens enable row level security;
alter table divisoes_itens force row level security;
create policy tenant_isolamento on divisoes_itens to app_rls
  using (estabelecimento_id = app_eid()) with check (estabelecimento_id = app_eid());
alter table divisoes_itens_participantes enable row level security;
alter table divisoes_itens_participantes force row level security;
create policy tenant_isolamento on divisoes_itens_participantes to app_rls
  using (estabelecimento_id = app_eid()) with check (estabelecimento_id = app_eid());

commit;
