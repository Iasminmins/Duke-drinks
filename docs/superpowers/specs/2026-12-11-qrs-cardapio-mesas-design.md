# QR Codes de consulta do cardápio por mesa

## Intenção

Permitir que clientes escaneiem um QR fixo em uma mesa e consultem o cardápio publicado, sem abrir comanda, fazer pedido ou chamar a equipe.

## Escopo

- Exibir uma ação para abrir/imprimir o QR de cada mesa ativa na tela **Mesas**.
- Oferecer uma página pronta para impressão com os QRs das mesas ativas.
- Levar cada QR a uma página pública de consulta, identificada pela mesa e usando o componente de cardápio somente leitura já existente.
- Manter edição e remoção de mesas no fluxo atual.

## Fora de escopo

- Criar comanda, permitir pedidos, chamar garçom ou acessar dados da mesa/comanda.
- Persistir tokens ou alterar o modelo de dados da mesa; o número da mesa identifica o destino público.

## Abordagens

1. Reutilizar o QR de comanda: descartada porque ele habilita pedidos e está ligado a uma comanda individual.
2. QR público por mesa para uma página de consulta, com impressão individual e coletiva: recomendada e aprovada na conversa; reutiliza `CardapioSomenteVisualizar`, `QRCodeSVG` e a listagem existente de mesas.

## Comportamento proposto

- A rota pública apresenta a marca e o cardápio publicado em modo somente leitura. O número da mesa pode aparecer como identificação, mas não altera a experiência nem cria uma sessão.
- A página da rota não deve consultar `entrarPorQr`, comandas, carrinho ou mutações de pedidos.
- QRs apontam para o subdomínio público da loja (`urlDoTenant(slug)`) e carregam o número da mesa, para que o visitante anônimo carregue o tenant correto.
- A tela **Mesas** oferece visualizar/imprimir um QR individual; uma página de impressão reúne as mesas ativas em cartões identificados pelo número.
- O cardápio continua respeitando produtos e categorias publicados pelo sistema.

## Restrições e chamadas do implementador

- Seguir o roteamento e carregamento multi-tenant já usado por `/c/[token]` e `/k/[token]`.
- Seguir `urlDoTenant(slug)` para gerar o domínio público canônico da loja, evitando localhost fixo e a perda de contexto no domínio principal.
- Escolher a URL pública estável e validação do número da mesa com base no roteamento existente; não é necessário segredo, pois a página não concede ações.

## Decisão de implementação

Ruling: usar `urlDoTenant(slug)/mesa/{numero}` em vez do domínio atual — o QR precisa identificar a loja sem cookie de equipe; no domínio principal o menu não consegue resolver o tenant para um visitante anônimo — se a resolução do host mudar, o link impresso pode exigir atualização.
