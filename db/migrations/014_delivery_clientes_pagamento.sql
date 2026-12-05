-- Cadastro reutilizável dos clientes de delivery e forma escolhida no pedido.
begin;
create table if not exists clientes_delivery (
  id text primary key default gen_random_uuid()::text,
  nome text not null check (length(trim(nome)) >= 2),
  celular text not null check (celular ~ '^[0-9]{10,11}$'),
  endereco text not null,
  observacao text not null default '',
  atualizado_em timestamptz not null default now()
);

alter table clientes_delivery add column if not exists estabelecimento_id text default app_eid();
alter table clientes_delivery alter column estabelecimento_id set default app_eid();
update clientes_delivery set estabelecimento_id=app_eid() where estabelecimento_id is null;
alter table clientes_delivery alter column estabelecimento_id set not null;
alter table clientes_delivery add constraint clientes_delivery_estabelecimento_fk
  foreign key (estabelecimento_id) references tenants(id) on delete cascade;
alter table clientes_delivery drop constraint if exists clientes_delivery_celular_key;
create unique index if not exists clientes_delivery_tenant_celular_uq on clientes_delivery(estabelecimento_id,celular);
create index if not exists clientes_delivery_tenant_idx on clientes_delivery(estabelecimento_id);
grant select, insert, update, delete on clientes_delivery to app_rls;
alter table clientes_delivery enable row level security;
drop policy if exists tenant_isolamento on clientes_delivery;
create policy tenant_isolamento on clientes_delivery to app_rls
  using (estabelecimento_id=app_eid()) with check (estabelecimento_id=app_eid());

alter table comandas add column if not exists forma_pagamento_delivery text
  check (forma_pagamento_delivery is null or forma_pagamento_delivery in ('dinheiro','pix','debito','credito'));
commit;
