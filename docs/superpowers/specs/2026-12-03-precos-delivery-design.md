# Preços de delivery por produto — design

## Intenção

Permitir cadastrar um preço de **Loja física** e outro de **Delivery** por produto. Pedidos criados na tela Delivery usam o preço de Delivery automaticamente; no Caixa de balcão, um toggle escolhe se a venda inteira usa os preços de Loja física ou Delivery.

## Abordagens

- **Preço por produto e canal na venda:** preço de Loja física atual preservado e preço de Delivery opcional no produto. Delivery usa o preço de Delivery; um toggle no caixa aplica um canal à venda inteira. **Escolhida:** corresponde ao pedido e mantém simples a escolha no caixa.
- **Um preço único de delivery por estabelecimento:** não atende quando produtos diferentes têm valores próprios.
- **Escolha de canal em cada item do carrinho:** permite misturar preços na mesma venda, mas não corresponde à escolha da venda como um todo descrita pelo usuário.

## Comportamento

- A tela de Produtos terá duas abas de listagem: **Loja física** e **Delivery**. A aba atual será identificada como Loja física; a aba Delivery exibirá o preço cadastrado para cada produto e permitirá editá-lo ali. O formulário de produto também poderá editar esse campo. Campo de Delivery vazio significa usar o preço de Loja física, para produtos que custam o mesmo nos dois canais.
- Na tela Delivery, a listagem, o resumo e o total do novo pedido usam o preço de Delivery quando preenchido; caso contrário, usam o preço de Loja física. O servidor registra os valores calculados como snapshot do pedido.
- Na tela Caixa de balcão, um toggle com opções **Loja física** e **Delivery** aplica o canal a todos os itens da venda. A troca atualiza preços das linhas, subtotal e total. O servidor recalcula a venda usando os preços cadastrados para o canal escolhido, sem confiar nos valores do navegador. O modo selecionado participa da chave/hash de idempotência.
- A navegação Cardápio será um grupo clicável que expande e recolhe os subitens, mantendo-o expandido quando a rota atual estiver dentro do grupo. **Adicionais** sai do grupo e permanece disponível como item próprio no menu.

## Fora de escopo

- Taxa de entrega, preço por bairro/distância, desconto automático ou mistura de canais na mesma venda.
- Alterar os preços de vendas já registradas.

## Restrições e decisões de implementação

- O preço normal atual passa a ser identificado como preço de Loja física.
- O preço de Delivery é opcional e persistido por produto, preservando valores atuais e pedidos existentes. O valor editado na aba Delivery da tela Produtos é a fonte usada pelo canal Delivery.
- A seleção no Caixa de balcão é por venda inteira; novos registros guardam o preço unitário efetivamente cobrado. Os rótulos são Loja física e Delivery.
- A implementação seguirá o stack existente: Next.js/React, serviços RPC, handlers PostgreSQL e migrations SQL.
