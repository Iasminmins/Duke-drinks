# Pagamento na mesa — design

## Intenção

Permitir que garçons recebam e encerrem comandas na mesa sem criar uma segunda lógica financeira. Todos os valores precisam continuar integrados ao caixa, pagamentos, relatórios e histórico existentes.

## Abordagens

- **Reutilizar a baixa atual da comanda (escolhida):** o garçom usa a mesma tela e RPC do caixa; o servidor valida uma configuração por estabelecimento e grava pagamento no caixa aberto com o usuário do garçom. Mantém idempotência, pagamento parcial, troco, saldo, fechamento e relatórios no fluxo atual.
- **Criar recebimento próprio do garçom:** criaria armazenamento ou regras paralelas e exigiria conciliação posterior. Rejeitada porque poderia deixar pagamentos fora do fechamento de caixa.
- **Dar acesso geral ao caixa ao garçom:** exporia rotinas de caixa e estorno que não fazem parte da cobrança na mesa. Rejeitada por ampliar permissões além do necessário.

## Comportamento

- O administrador pode ativar **Permitir cobrança na mesa pelo garçom** em Configurações; o padrão é desligado.
- Com a opção ativa, o garçom pode abrir a baixa de uma comanda aberta ou aguardando pagamento, escolher forma e valor, registrar dinheiro/troco e fazer pagamento parcial.
- A baixa só é aceita quando existe caixa aberto. O servidor valida a permissão e o caixa; a interface mostra essa condição.
- Pagamento parcial conserva a comanda aguardando pagamento e mostra o restante. Ao quitar, a comanda fecha e sua mesa volta a livre pela regra atual.
- Toda baixa usa `pagamentos`, o caixa aberto, o ID do usuário, idempotência e as consultas de resumo/relatório existentes. Estorno continua restrito ao caixa ou administrador.
- A ação **Chamar o caixa** permanece disponível como alternativa. A configuração nunca permite ao garçom abrir/fechar caixa, estornar ou alterar desconto.

## Fora de escopo

- Cobrança por cartão via maquininha ou integração financeira externa.
- Estorno pelo garçom.
- Divisão automática entre formas sem registrar cada pagamento separadamente.
