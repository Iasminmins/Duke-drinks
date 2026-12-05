alter table estabelecimento
  add column if not exists celular_obrigatorio_comanda boolean not null default true;
