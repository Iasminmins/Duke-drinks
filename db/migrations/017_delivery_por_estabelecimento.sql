-- Delivery permanece habilitado nas lojas existentes para preservar o uso atual.
-- Novas lojas começam com o recurso desligado e podem habilitá-lo nas configurações.
begin;

update estabelecimento
set modulos = coalesce(modulos, '{}'::jsonb) || '{"delivery":true}'::jsonb
where not (coalesce(modulos, '{}'::jsonb) ? 'delivery');

alter table estabelecimento
  alter column modulos set default '{"balcao":false,"estoque":false,"nfce":false,"delivery":false}'::jsonb;

commit;
