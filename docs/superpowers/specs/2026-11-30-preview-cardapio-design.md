# Prévia do cardápio para administradores

## Intenção

Dar à administradora um acesso direto para conferir como o cardápio publicado aparece para o cliente, inclusive fotos, categorias, preços e adicionais, e chegar rapidamente às telas que editam esses dados.

## Objetivos

- Adicionar uma ação visível em Áreas de trabalho para abrir a prévia.
- Mostrar apenas categorias e produtos ativos, reutilizando os componentes visuais do cardápio do cliente.
- Manter a prévia em modo de leitura: sem comanda, carrinho, pedido ou chamada de garçom.
- Oferecer atalhos para produtos/fotos, categorias, adicionais e configurações da loja.
- Restringir a rota à sessão administrativa existente.

## Fora de escopo

- Criar um link público genérico de pedidos; pedidos reais continuam ligados ao QR de uma comanda.
- Alterar publicação, dados ou fluxo de pedidos do cliente.

## Abordagens

- Abrir uma comanda existente: mostra a experiência real, mas permite ações reais do cliente. Não atende à necessidade de revisar sem risco operacional.
- Criar uma prévia administrativa somente leitura: reutiliza a lista visual de produtos e os dados publicados, mantendo pedidos desabilitados. **Escolhida**, pois mostra o resultado real sem criar uma venda.

## Decisões de implementação

- Rota: `/admin/cardapio/visualizar`, coberta pelo layout administrativo.
- A fonte será `getCardapio()` para espelhar a publicação atual; dados da loja alimentam o cabeçalho/identidade.
- A página terá um aviso de prévia e links de edição para produtos, categorias, adicionais e configurações.
- A tela de QR `/c/[token]` permanece associada a uma comanda e não muda.

## Restrições

- Sem dependências novas.
- Interface responsiva e textos em português.
- Não expor ações de pedido ou dados de comanda na prévia.
