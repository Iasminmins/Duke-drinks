# Caixa e Atendimento por sessão — design

## Intenção

Deixar claro o movimento do caixa atual sem perder de vista comandas que continuam em atendimento. Abrir e fechar o caixa delimita quais pagamentos e fechamentos pertencem à sessão.

## Objetivos

- Com caixa fechado, manter comandas abertas e aguardando pagamento visíveis; fechar o caixa não altera nem encerra essas comandas.
- Após abrir um caixa, começar a mostrar e contabilizar os fechamentos daquela sessão.
- Na tela Atendimento, acompanhar comandas abertas, pedidos de conta, chamados de garçom e comandas fechadas na sessão atual.
- Atualizar as telas automaticamente para refletir atividade em outros dispositivos.

## Fora de escopo

- Não alterar itens, pagamentos ou dados das comandas existentes.
- Não fechar ou cancelar comandas automaticamente ao fechar o caixa.
- Não incluir fechamentos de sessões anteriores na lista operacional do Caixa; continuam disponíveis no Histórico.
- Não mudar a regra de totalização do caixa: pagamentos continuam vinculados ao caixa em que foram registrados.

## Abordagens consideradas

1. **Pendências globais e fechamentos da sessão atual (escolhida como padrão)** — comandas abertas/aguardando ficam visíveis independente do caixa; fechamentos na lista operacional ficam limitados à sessão atual. Mantém continuidade sem misturar o movimento de sessões.
2. **Todas as fechadas no Caixa** — preserva contexto histórico na tela operacional, mas mistura sessões e exige filtro por sessão/data para separar o movimento.

## Comportamento e decisões

- A tela Caixa lista comandas abertas e aguardando pagamento mesmo sem caixa aberto. Essas comandas não contam como venda recebida.
- Com caixa aberto, fechadas após o horário de abertura aparecem na lista de fechadas da sessão atual. Sem caixa aberto, não há uma sessão atual cujos fechamentos devam aparecer nessa lista.
- Atendimento exibe as comandas abertas/aguardando sem depender do caixa e indica visualmente estados “Chamando garçom” e “Pediu a conta”. Também exibe fechadas da sessão atual.
- Chamados e pedidos de conta permanecem visíveis até a ação existente resolvê-los; fechamentos aparecem somente durante a sessão em que ocorreram.
- As telas atualizam periodicamente e invalidam os dados locais quando o caixa abre ou fecha.
- Usar a data/hora de abertura da sessão existente para delimitar fechamentos; preservar comandas e pagamentos persistidos sem migração ou alteração de dados históricos.

## Restrições

- Preservar dados atuais de comandas e produtos.
- Reutilizar a estrutura existente de abertura/fechamento do caixa, status das comandas, `chamado_em` e `fechada_em`.
- Evitar alterar consumidores existentes da consulta de comandas ativas; criar uma consulta própria para Atendimento se necessário.

## Questões para revisar

- Confirmar se este recorte corresponde ao esperado: pendentes sempre visíveis; fechamentos operacionais apenas da sessão atual; Histórico para sessões anteriores.
- Confirmar se os itens de Atendimento devem incluir fechadas da sessão atual, além de chamados e pedidos de conta.
