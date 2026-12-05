alter table comandas add column if not exists observacao_fechamento text not null default '';
alter table comandas add column if not exists arquivada_em timestamptz;
alter table comandas add column if not exists arquivada_por text references usuarios(id);
alter table comandas add column if not exists dados_historico_editados_em timestamptz;
alter table comandas add column if not exists dados_historico_editados_por text references usuarios(id);

create index if not exists comandas_arquivadas_historico_idx
  on comandas (arquivada_em, fechada_em desc)
  where status in ('fechada','cancelada');
