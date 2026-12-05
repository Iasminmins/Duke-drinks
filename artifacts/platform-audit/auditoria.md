# Auditoria de consistência da plataforma

## Escopo

Inventário estático das 46 rotas do app e inspeção visual das telas principais em produção: painel e áreas, configurações, produtos, caixa de balcão, comandas, atendimento, produção, cartões QR e login. A captura com os QR codes ficou apenas no workspace local e não é publicada neste repositório.

## Objetivo

Deixar a plataforma fácil de reconhecer e usar entre áreas, sem prejudicar fluxos que precisam de apresentação própria: operação dos funcionários, cardápio do cliente e impressão física.

## O que já está consistente

- As áreas internas compartilham navegação lateral persistente, cabeçalho, cores de estado e um conjunto de componentes para cartões, campos, botões e avisos.
- A hierarquia tipográfica combina títulos de exibição com texto de leitura, e os nomes das telas aparecem no cabeçalho e no menu.
- O menu mantém as outras áreas acessíveis ao navegar; há grupos por operação, produção e cardápio, com rolagem própria na lateral.
- Atendimento, caixa, comandas e cozinha usam estados vazios que indicam o próximo passo.
- O painel de áreas ajuda a administradora a encontrar as telas e os links de acesso dos funcionários.
- Os cartões impressos têm tamanho A4, fundo branco e QR contrastante, adequados à leitura e à impressão.

## Riscos e diferenças encontradas

1. **Entrada e identidade visual:** `/login`, `/cadastro` e páginas do produto usam a identidade azul e clara do Comandou; depois da entrada, as telas da loja usam a marca do estabelecimento e a paleta operacional clara/dourada. Essa diferença é intencional: o login apresenta o produto e o painel representa a loja.
2. **Títulos e ações:** o shell agora fornece um título principal único e consistente nas telas de painel. Algumas páginas ainda têm cabeçalhos e ações próprios por causa de seus fluxos específicos; convém uniformizar esses cabeçalhos em uma etapa visual posterior, sem remover as ações.
3. **Temas:** coexistem tema de produto, tema claro/escuro do painel, fundos de marca e temas por estabelecimento. O texto de erro interno agora usa um token semântico com contraste ajustado por tema. A impressão e o cardápio do cliente também têm estilos próprios.
4. **Acesso por funcionário:** a navegação completa do admin e os menus reduzidos por função precisam permanecer claramente distintos. O admin deve conservar acesso global; cada funcionário deve ver somente os destinos da função atribuída.
5. **Densidade e telas menores:** em telas médias, o caixa passa de duas colunas para uma; isso protege a largura, mas exige rolagem para concluir uma venda. A auditoria visual foi feita em viewport de desktop, não em celulares físicos.
6. **Acessibilidade:** os principais campos têm rótulos e o foco visível é definido globalmente. Faltou verificação com teclado, leitor de tela, zoom e contraste medido; portanto, isto não é uma declaração de conformidade WCAG.

## Etapas e saúde geral

1. **Painel e navegação lateral — Boa.** O admin mantém áreas, grupos, rota ativa e acesso às telas sem esconder as opções ao navegar.
2. **Áreas do sistema — Boa.** Organiza o trabalho em Salão, Cozinha/Bar, Caixa, Cardápio e Loja/Equipe; pode servir como ponto inicial da administradora.
3. **Cadastros e configurações — Boa.** O título da rota passou a aparecer no cabeçalho compartilhado; cabeçalhos de conteúdo e ações continuam específicos conforme a página.
4. **Caixa e atendimento — Boa.** A busca, estados vazios e ações principais estão claros; na largura média observada, o painel de pagamento fica abaixo do carrinho.
5. **Produção — Boa.** Cozinha/Bar mantêm os mesmos elementos de navegação e estados, com um quadro próprio em colunas adequado à operação.
6. **Login — Boa como superfície do produto.** Foi centralizado no desktop e mantém a identidade azul/clara do Comandou, separada da identidade operacional da loja.
7. **Cartões e impressão QR — Boa como superfície especializada.** A barra escura é de controle e as fichas brancas são o material físico; essa diferença é funcional e deve permanecer. O conteúdo está centralizado na área imprimível.
8. **Cardápio e pedido do cliente por QR — Não verificado visualmente nesta rodada.** As rotas existem, mas precisam de um QR de demonstração seguro para inspecionar o fluxo ponta a ponta sem abrir uma comanda real.

## Recomendações

1. Definir um único conjunto de regras para as telas internas: tamanhos de título, espaçamentos, largura de conteúdo, cabeçalho com ações, botões, campos, cartões, estados e mensagens.
2. Aplicar essas regras gradualmente a Admin, Caixa, Atendimento e Cozinha/Bar, começando pelos cabeçalhos, cadastros e áreas com maior uso.
3. Manter modos claramente delimitados para o cardápio do cliente, login/cadastro do produto e impressão. Reutilizar tokens de marca onde fizer sentido, sem forçar uma folha impressa a parecer uma tela administrativa.
4. Preservar a navegação global do admin e os menus limitados por função; padronizar o comportamento de recolher/abrir sem ocultar a navegação por engano.
5. Depois das alterações, revisar rotas em desktop e celular, incluindo login, cadastros, caixa, atendimento, KDS e QR de demonstração; fazer uma verificação de teclado e foco.

## Limites da auditoria

As telas internas foram observadas em produção com dados já existentes e estados vazios. Não foram criados pedidos, comandas ou vendas. O fluxo do cliente no QR não foi aberto sem um QR de demonstração; acessibilidade foi avaliada parcialmente por inspeção visual e da árvore de acessibilidade, sem ferramentas de medição ou teste com leitor de tela.

## Revisão de padronização

- Títulos de rota internos agora são h1 no cabeçalho compartilhado; etiquetas de produtos ganhou breadcrumb próprio, e a página de Áreas não repete o título no corpo.
- Cores de alerta/erro internas usam `danger-fg`, definido para os temas escuro, claro e Comandou. O cardápio do cliente preserva o estilo da sua superfície pública.
- O espaçamento horizontal do conteúdo foi ajustado em telas pequenas e grandes. Largura e recolhimento da sidebar, drawer móvel, quadro KDS e impressão A4 permanecem inalterados.
- A revisão de código não substitui uma inspeção visual de todas as rotas após build; o QR público e estados com dados reais ainda precisam de demonstração segura para avaliação ponta a ponta.
