# Resumo de drinks no dashboard

## Intenção

Dar à equipe uma leitura rápida de quantos produtos da categoria **Drinks** foram vendidos e quanto faturaram, sem misturar esses números com a visão geral de todos os produtos.

## Abordagens

1. **Aba Drinks no dashboard existente** — aprovada na conversa. Mantém a visão geral limpa e reutiliza os filtros de data que a equipe já conhece.
2. Um cartão único na visão geral — mais simples, mas mistura dados de drinks com o resumo geral e não acomoda o detalhamento solicitado.
3. Uma nova página administrativa — separaria mais, mas adicionaria navegação para um relatório que cabe na estrutura existente do dashboard.

## Escopo

- Adicionar uma aba **Drinks** ao dashboard, separada de **Visão geral** e **Delivery**.
- Reutilizar os filtros atuais de período e data de referência.
- Mostrar quantidade total de unidades vendidas e faturamento dos itens da categoria **Drinks** no período selecionado.
- Mostrar a quantidade e o faturamento por drink.
- Para intervalos com mais de um dia, mostrar também a evolução diária da quantidade vendida.
- Exibir estado vazio quando não houver drinks vendidos no período.

## Regras de dados

- Considerar produtos cuja categoria atual tenha o nome `Drinks`, sem diferenciar maiúsculas/minúsculas ou espaços externos.
- Contar itens de comandas fechadas e vendas de balcão concluídas, como os relatórios existentes do dashboard.
- Excluir itens cancelados e vendas não concluídas.
- Usar o fuso `America/Sao_Paulo`, igual aos relatórios existentes.
- O filtro de data e agrupamento continua controlando todos os painéis do dashboard.

## Fora de escopo

- Incluir automaticamente cervejas, chopp ou itens de outras categorias do setor Bar.
- Medir estoque, preparo, pedidos ainda abertos ou margem de lucro.
- Alterar a visão geral, a aba Delivery ou o cadastro do cardápio.

## Resolução do implementador

- Reutilizar o padrão de abas e componentes de indicadores já usado na página `/admin`.
- Agregar as vendas no servidor, juntando itens de comandas fechadas e vendas de balcão concluídas.
- Usar os filtros existentes de dia, semana, mês e ano; a evolução diária acompanha a data selecionada.
- Como o histórico guarda o produto e não uma cópia da categoria, a categoria atual define se o produto aparece no relatório. Se a categoria for alterada depois da venda, os períodos históricos acompanharão a nova categoria.
