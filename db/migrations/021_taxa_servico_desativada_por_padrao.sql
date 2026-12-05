update comandas
set cobrar_taxa_servico = false
where status in ('aberta', 'aguardando_pagamento');

alter table comandas
  alter column cobrar_taxa_servico set default false;
