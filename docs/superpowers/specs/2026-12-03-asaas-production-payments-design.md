# Integração de assinaturas do Asaas em produção

## Intenção

Permitir que clientes do Comandou iniciem e paguem a assinatura dentro do sistema usando cartão de crédito recorrente, Pix e boleto mensal. O Asaas será a fonte do estado financeiro; o Comandou libera ou bloqueia o acesso com base nos eventos de pagamento recebidos.

## Estado atual

- A página `/assinatura` informa o período de teste, o status e o vencimento, mas direciona contratação e renovação para o WhatsApp.
- O plano Profissional custa R$ 139/mês para o primeiro estabelecimento e acrescenta R$ 120/mês por estabelecimento adicional.
- O cadastro cria um grupo próprio por cliente. Estabelecimentos que a equipe vincular ao mesmo grupo compartilham a cobrança.
- O sistema já registra `trial`, `ativo`, `suspenso` e `cancelado`, com datas de teste e pagamento, e bloqueia operações quando a assinatura não está liberada.
- Não há integração Asaas, tabela de assinaturas/cobranças externas nem endpoint de webhook.

## Meta e limites

- Criar uma assinatura mensal por grupo, com o preço calculado pelo número de estabelecimentos vinculados.
- Mostrar três cards de preço na página Assinatura: 1 estabelecimento por R$ 139/mês, 2 por R$ 259/mês e 3 por R$ 379/mês; informar que cada estabelecimento adicional custa R$ 120/mês.
- Permitir cartão recorrente, Pix e boleto; mostrar o próximo passo correto para o método escolhido.
- Atualizar acesso somente após confirmação de pagamento pelo Asaas, sem considerar a criação de checkout/cobrança como pagamento.
- Processar webhooks de forma autenticada, idempotente e tolerante a reentregas.
- Nunca apagar dados de uma empresa por inadimplência. Após o vencimento, conceder 7 dias corridos para regularização; depois, bloquear o acesso até a confirmação do pagamento, preservando todos os dados.
- Não armazenar número, validade ou CVV do cartão no Comandou; usar a página hospedada do Asaas para o fluxo de pagamento quando disponível.
- Não alterar cadastros de clientes nem iniciar cobranças ao implantar a integração. A cobrança começa quando o próprio assinante escolhe contratar.

## Abordagens consideradas

1. **Assinatura recorrente do Asaas e checkout hospedado para cartão (recomendada).** Usar Checkout recorrente hospedado para cartão, evitando que Comandou receba dados do cartão. Criar assinaturas pelo endpoint de assinaturas para Pix e boleto; cada ciclo gera uma cobrança que o cliente paga. Vantagem: os três métodos usam o recurso de recorrência do Asaas e o cartão fica no checkout hospedado. Trade-off: Pix e boleto exibem instruções de pagamento de cada ciclo em vez de débito automático.
2. **Cobranças mensais avulsas e links de pagamento.** Gerar uma cobrança a cada ciclo para todos os métodos. Vantagem: fluxo inicial mais simples. Trade-off: não usa o recurso de assinatura do Asaas e exige mais lógica de renovação e reconciliação no Comandou.

## Proposta escolhida

O usuário escolheu oferecer cartão recorrente e pagamentos mensais por Pix/boleto, e pediu configuração de produção. Proposta: abordagem 1, com Checkout hospedado para cartão e assinaturas do Asaas para Pix e boleto. Uma assinatura financeira será ligada ao grupo de estabelecimentos, mantendo separados grupos de empresas/clientes distintos.

## Fluxo proposto

1. Na página Assinatura, o administrador vê três cards de preço (1: R$ 139/mês; 2: R$ 259/mês; 3: R$ 379/mês), com a observação de R$ 120/mês por unidade adicional. Escolhe o número de estabelecimentos, informa/confirma os dados de cobrança solicitados pelo Asaas e seleciona cartão, Pix ou boleto.
2. O backend valida o grupo, calcula o valor mensal no servidor, cria ou reutiliza o cliente Asaas e registra a relação entre o grupo e os identificadores externos.
3. Para cartão, o backend cria Checkout `RECURRENT` hospedado no Asaas e redireciona o cliente. Para Pix e boleto, cria uma assinatura mensal pela API e devolve as instruções da primeira cobrança; os próximos ciclos também exigem pagamento do cliente.
4. A página de retorno informa que o pagamento está sendo confirmado; ela não libera acesso por si só.
5. Um endpoint público recebe webhooks do Asaas, valida o token configurado, registra evento/identificador, trata duplicatas e atualiza status e vencimento do grupo conforme os eventos de pagamento relevantes.
6. Cobranças em atraso mantêm o acesso por 7 dias corridos após o vencimento. A partir do 8º dia, o sistema bloqueia operações até regularização, mas nunca apaga dados da empresa por falta de pagamento.
7. Eventos de falha, estorno, chargeback ou cancelamento são registrados e aplicam a regra de acesso correspondente; estorno e chargeback ficam para revisão antes de uma decisão de bloqueio diferente da regra de atraso.

## Segurança e operação

- Chaves de API e token de autenticação do webhook ficam apenas em variáveis secretas do servidor/deploy, nunca em código, navegador, logs ou mensagens.
- A chave de produção deve ser criada pelo administrador no Asaas e inserida diretamente no gerenciador de segredos do deploy.
- Não executar cobrança de produção, assinar clientes existentes ou salvar dados de cartão durante a implantação.
- Configurar e validar a URL pública do webhook depois que o endpoint estiver publicado; responder rapidamente em 2xx e processar eventos idempotentemente.
- Separar configuração de produção e Sandbox, ainda que o usuário tenha pedido seguir inicialmente em produção; evitar qualquer operação real durante a integração técnica.

## Pontos que ficam para implementação

- Definir nomes de variáveis de ambiente e migration de IDs Asaas/eventos.
- Mapear os eventos oficiais de Checkout, assinatura e pagamentos para o estado local.
- Preservar o período de teste de 14 dias e definir como a primeira cobrança se encaixa no fim do teste.
- Implementar criação/reativação/cancelamento e atualização de preço de assinaturas sem duplicar cobranças em retries.
- Adaptar a tela Assinatura com status pendente, pagamento confirmado, cobrança vencida e link para regularização.

## Decisões para aprovação

Proponho estes padrões para fechar as regras do produto antes de implementar:

- **Quem contrata:** somente o administrador do grupo. A solicitação atual de estabelecimentos já exige o papel `admin`.
- **Mudança na quantidade/preço:** aplicar o novo valor no próximo ciclo, sem cobrança proporcional no meio do ciclo.
- **Atraso e dados:** manter acesso durante 7 dias corridos após o vencimento; bloquear no 8º dia até regularização. Nunca apagar dados por inadimplência.
- **Cancelamento:** interromper renovações futuras e manter o acesso até a data já paga, seguido da tolerância normal de 7 dias. Estorno/chargeback fica para revisão do suporte.
- **Período de teste:** permitir informar o método de pagamento durante os 14 dias; programar a primeira cobrança para o fim do teste. Sem pagamento confirmado, não ativar a assinatura paga.

Se esses padrões forem aprovados, ficam como regra inicial. Se algum não servir para a operação, deve ser corrigido antes do plano de implementação.
