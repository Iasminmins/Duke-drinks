begin;
alter table comandas
  add column if not exists tipo_atendimento text not null default 'local'
    check (tipo_atendimento in ('local','delivery')),
  add column if not exists endereco_entrega text,
  add column if not exists status_entrega text not null default 'recebido'
    check (status_entrega in ('recebido','preparando','pronto','saiu','entregue'));

alter table pedidos drop constraint if exists pedidos_origem_check;
alter table pedidos add constraint pedidos_origem_check check (origem in ('cliente','garcom','delivery'));
create index if not exists comandas_delivery_idx on comandas (tipo_atendimento, aberta_em desc);
commit;
