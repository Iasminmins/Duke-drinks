-- Quantidade fracionada em pedidos para produtos vendidos por kg.
alter table itens_pedido drop constraint if exists itens_pedido_quantidade_check;
alter table itens_pedido alter column quantidade type numeric(12,3) using quantidade::numeric;
alter table itens_pedido add constraint itens_pedido_quantidade_check check (quantidade > 0 and quantidade <= 50);
alter table itens_pedido add column if not exists estoque_baixado boolean not null default false;

-- Pedidos via QR também movimentam estoque, embora não tenham usuário da equipe associado.
alter table movimentos_estoque alter column usuario_id drop not null;
