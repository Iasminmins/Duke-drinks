alter table estabelecimento
  add column if not exists garcom_pode_receber_pagamento boolean not null default false;
