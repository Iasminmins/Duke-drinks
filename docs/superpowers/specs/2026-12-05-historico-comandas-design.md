# Histórico detalhado e fechamento de comandas

## Objetivo

Deixar o histórico de comandas mais fácil de consultar e corrigir, permitir desconto e observação no fechamento e remover comandas da lista sem apagar seus registros financeiros.

## Estado atual

- O histórico filtra por período, forma de pagamento e operador e abre um detalhe com itens, totais e pagamentos.
- O detalhe é somente leitura no histórico. A edição de cliente e desconto existente só funciona antes do fechamento.
- O último pagamento fecha a comanda automaticamente; esse fluxo ainda não recebe observação de fechamento.
- Não existe arquivamento de comandas.

## Abordagens consideradas

1. **Desconto no fechamento e histórico corrigível (selecionada):** aplicar o desconto atomicamente junto ao pagamento, antes de fechar. Depois, permitir corrigir cliente e observação; preservar itens e pagamentos.
2. **Editar descontos após fechar:** exigir ajuste financeiro e conciliação de pagamentos/caixa. Essa opção amplia o risco de divergência nos registros do caixa.

O arquivamento é recuperável: registros arquivados saem da lista padrão e podem ser consultados e restaurados. Administradores também podem escolher exclusão permanente, após confirmação destacada; ela apaga a comanda, seus itens e pagamentos vinculados e altera os relatórios do caixa. Produtos do cardápio e outras comandas não são apagados.

## Comportamento

- O histórico permite buscar por número e cliente, filtrar arquivadas e exibir tipo de atendimento, horário, operador, itens, valores, desconto, observação e pagamentos.
- Ao registrar pagamento no fechamento, a equipe pode informar desconto em reais e observação. O servidor valida e grava ambos na mesma transação que registra o pagamento; o desconto não pode reduzir o total abaixo do já pago. A observação de fechamento é salva quando a comanda realmente fecha.
- Na consulta de uma comanda fechada ou cancelada, caixa/admin podem editar nome, celular e observação. Itens, pagamentos e desconto ficam bloqueados depois do fechamento.
- Caixa/admin podem arquivar comandas fechadas ou canceladas e restaurá-las pela lista de arquivadas.
- Administradores podem escolher excluir permanentemente uma comanda encerrada; o servidor remove os pagamentos e pedidos vinculados na mesma transação e mantém intactos os produtos.
- Registros existentes recebem valores padrão vazios/nulos nas novas colunas; nenhum item, pagamento, comanda ou produto será regravado pela migração.

## Dados e segurança

Adicionar à tabela `comandas` observação de fechamento, data/usuário do arquivamento e data/usuário da última edição de dados históricos. Todas as operações permanecem limitadas ao estabelecimento da sessão. A API recusa alteração de itens, pagamentos e desconto em comandas encerradas.

## Verificação

- Build de produção e checagem de tipos.
- Conferir a lista, busca, detalhe, edição de cliente/observação, arquivamento/restauração e desconto antes de fechar.
- Confirmar no banco que a migração alterou apenas o esquema e que registros existentes de itens/pagamentos continuam intactos.

## Ajuste do fluxo de fechamento na tela Comandas

- Comandas fechadas nas últimas 24 horas permanecem visíveis na aba Todas e também têm uma aba Fechadas com contador; a lista identifica quando foram encerradas e mostra o valor efetivamente pago.
- Se o desconto cobrir todo o total e ainda não houver pagamento, a tela oferece confirmação de fechamento com observação opcional. A comanda é fechada sem criar um pagamento de valor zero; pagamentos parciais continuam sendo registrados pelo fluxo normal.
- A aba Fechadas usa por padrão a data de hoje no fuso de São Paulo e permite escolher outro dia. O histórico ganha atalhos Hoje, Ontem, Últimos 7 dias e Este mês, resumo de recebimentos/descontos/cancelamentos e detalhamento recolhível por dia.
