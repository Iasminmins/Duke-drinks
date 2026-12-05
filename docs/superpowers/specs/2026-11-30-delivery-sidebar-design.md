# Preferências do menu e operação de Delivery

## Objetivo

Permitir que a administração personalize quais links aparecem na própria navegação e operar pedidos de entrega em uma tela dedicada, integrada a pedidos, KDS, comandas e caixa.

## Decisões

- Preferências do menu ficam por estabelecimento, em Configurações, e afetam somente a navegação administrativa. Configurações nunca pode ser ocultada. A filtragem não altera permissões nem URLs.
- A primeira versão de Delivery é interna: a equipe registra pedidos recebidos por telefone/balcão, informa cliente, telefone e endereço, escolhe produtos e acompanha recebido/preparando/pronto/saiu para entrega/entregue.
- Produtos de delivery são gravados como pedidos vinculados a uma comanda sem mesa, com origem `delivery`, preservando preços, adicionais, estoque e produção de cozinha/bar já existentes. No pedido, a equipe escolhe Pix (e confirma o recebimento manualmente para registrar no caixa aberto e fechar a comanda), dinheiro ou cartão (mantém a comanda aberta e aguarda baixa no caixa).
- Clientes de delivery ficam salvos por celular, com nome e endereço reutilizados nos próximos pedidos e edição em uma aba própria.
- O dashboard permite filtrar por semana, mês ou ano e tem uma aba Delivery com contagem de pedidos, faturamento e produtos mais vendidos no mesmo intervalo.
- Relatório de mais vendidos deve filtrar pedidos de Delivery e respeitar o estabelecimento e o intervalo selecionado.
- Não inclui checkout público, cobrança online via gateway, cálculo de frete por CEP nem integração com entregadores.

## Persistência

- `estabelecimento.abas_ocultas_admin text[] not null default '{}'` armazena hrefs permitidos do menu.
- `comandas.tipo_atendimento` distingue salão e delivery; metadados incluem endereço e status do trajeto.
- `pedidos.origem` aceita `delivery` além de `cliente` e `garcom`.
- `clientes_delivery` mantém cadastro reaproveitável indexado por estabelecimento e celular; `comandas.forma_pagamento_delivery` armazena a forma escolhida.
- Relatórios usam `itens_pedido` e pedidos `delivery`, agregando quantidade e faturamento.

## Experiência

- Configurações tem uma lista agrupada de abas com switches e aviso de que isso não revoga acessos.
- Sidebar e mobile drawer ocultam os links escolhidos. Grupos sem filhos visíveis também somem; Configurações permanece.
- Delivery aparece na navegação administrativa, permite criar pedido, editar quantidade por peso em kg, escolher forma de pagamento, pesquisar/filtrar pedidos, avançar estado de entrega e abrir o caixa na comanda correspondente.
- Clientes aparece na navegação administrativa, permite cadastrar e editar clientes por celular.
- Dashboard tem filtros semana/mês/ano e abas geral/Delivery com faturamento e contagem do canal.

## Segurança e consistência

- RPCs exigem papel administrativo, caixa ou garçom conforme operação e utilizam tenant context já existente.
- A criação valida cliente/endereço e reutiliza as mesmas regras de produto ativo, estoque disponível, quantidade e adicionais do pedido existente.
- Alteração de status de entrega é limitada aos estados válidos e a comandas de delivery.
- Nenhuma tela de funcionário lê ou aplica a preferência de abas do administrador.
