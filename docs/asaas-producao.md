# Configuração Asaas em produção

## Segredos do Vercel

No projeto `comandou-tech`, abra **Settings → Environment Variables** e adicione para **Production**:

- `ASAAS_API_KEY`: chave de produção revelada uma única vez pelo Asaas.
- `ASAAS_WEBHOOK_TOKEN`: token aleatório próprio de 32 a 255 caracteres, sem espaços, diferente da chave de API.
- `NEXT_PUBLIC_APP_URL`: `https://comandou-tech.vercel.app` (ou o domínio público definitivo).

Não envie a chave ou o token por chat e não os coloque em arquivos versionados. A chave da API precisa ficar habilitada; não habilite permissão de saque para esta integração.

## Banco e implantação

Antes de ativar pagamentos, aplique `db/migrations/016_asaas_billing.sql` ao banco de produção e publique o app com as duas credenciais privadas configuradas. A publicação precisa terminar com sucesso para que a rota pública do webhook exista.

## Webhook do Asaas

Em **Integrações → Webhooks**, crie um webhook para cobranças, assinaturas e Checkout com a URL final:

`https://comandou-tech.vercel.app/api/asaas/webhook`

No campo de autenticação/token do webhook, use exatamente o valor de `ASAAS_WEBHOOK_TOKEN` (não use a chave da API). Habilite:

- Checkout: `CHECKOUT_PAID`, `CHECKOUT_CANCELED`, `CHECKOUT_EXPIRED`.
- Assinaturas: `SUBSCRIPTION_CREATED`, `SUBSCRIPTION_UPDATED`, `SUBSCRIPTION_INACTIVATED`, `SUBSCRIPTION_DELETED`.
- Cobranças: `PAYMENT_CREATED`, `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `PAYMENT_REFUNDED`, `PAYMENT_PARTIALLY_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED`, `PAYMENT_CHARGEBACK_DISPUTE`, `PAYMENT_AWAITING_CHARGEBACK_REVERSAL`, `PAYMENT_RESTORED`.

O endpoint responde HTTP 200 depois de registrar/processar cada evento. Reentregas usam o ID do evento e não duplicam o período pago. A página de retorno do checkout nunca libera acesso; a confirmação vem dos eventos de cobrança.

## Cobranças e acesso

Cartão usa Checkout recorrente hospedado pelo Asaas. Pix e boleto geram cobrança mensal manual por assinatura. Valores são calculados no servidor: R$ 139/mês para uma loja e +R$ 120/mês por estabelecimento adicional. O teste de 14 dias informa a primeira data de vencimento. O acesso mantém os dados e permanece disponível até sete dias corridos depois do vencimento; no oitavo dia bloqueia operações, sem apagar nada.

Nenhuma cobrança é criada automaticamente para clientes atuais. A assinatura só começa após um administrador selecionar o plano e escolher **Contratar**.
