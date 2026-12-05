begin;

create table if not exists assinaturas_asaas (
  grupo_id text primary key references grupos_estabelecimentos(id) on delete restrict,
  tenant_id text not null references tenants(id) on delete restrict,
  customer_id text,
  subscription_id text unique,
  checkout_id text unique,
  metodo text not null check (metodo in ('CREDIT_CARD','PIX','BOLETO')),
  quantidade integer not null check (quantidade between 1 and 20),
  valor_mensal numeric(12,2) not null check (valor_mensal > 0),
  status text not null default 'pendente',
  proximo_vencimento date not null,
  pago_ate timestamptz,
  operacao_id text not null unique,
  checkout_url text,
  invoice_url text,
  pix_qr_code text,
  pix_copia_e_cola text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists assinaturas_asaas_customer_idx on assinaturas_asaas(customer_id);
create index if not exists assinaturas_asaas_subscription_idx on assinaturas_asaas(subscription_id);

create table if not exists asaas_pagamentos (
  payment_id text primary key,
  grupo_id text not null references grupos_estabelecimentos(id) on delete restrict,
  subscription_id text,
  vencimento date,
  status text not null,
  pago_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
create index if not exists asaas_pagamentos_grupo_idx on asaas_pagamentos(grupo_id, vencimento desc);

create table if not exists asaas_webhook_eventos (
  evento_id text primary key,
  tipo text not null,
  recurso_id text,
  recebido_em timestamptz not null default now(),
  processado_em timestamptz,
  erro text
);
create index if not exists asaas_webhook_eventos_pendentes_idx on asaas_webhook_eventos(recebido_em) where processado_em is null;

commit;
