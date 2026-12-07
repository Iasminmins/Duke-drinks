-- Produtos removidos do cardápio ficam no histórico, mas liberam seu código
-- de barras para cadastro em outro produto.
begin;

drop index if exists produtos_codigo_barras_uq;

create unique index produtos_codigo_barras_uq
  on produtos (estabelecimento_id, codigo_barras)
  where ativo and codigo_barras is not null and codigo_barras <> '';

commit;
