begin;

alter table produtos
  add column if not exists preco_delivery numeric(10,2)
  check (preco_delivery is null or preco_delivery >= 0);

commit;
