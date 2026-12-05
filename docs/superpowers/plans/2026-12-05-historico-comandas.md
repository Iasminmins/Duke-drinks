# Histórico e fechamento de comandas

> **Implementação:** execução inline nesta sessão, sem subagentes.

**Goal:** Dar mais contexto e busca ao histórico, registrar desconto/observação no fechamento, corrigir cliente/observação depois e arquivar/restaurar comandas sem apagar os dados financeiros.

**Architecture:** Adicionar colunas nullable/defaulted na tabela `comandas`, sem reescrever dados existentes. A transação de pagamento grava o desconto antes de calcular a baixa e salva a observação se a baixa efetivamente fechar a comanda. RPCs com escopo de tenant oferecem edição histórica limitada e arquivamento recuperável.

**Tech Stack:** Next.js 15, React Query, TypeScript, PostgreSQL via Neon RPC/RLS.

**Spec:** `docs/superpowers/specs/2026-12-05-historico-comandas-design.md`

## Global Constraints

- Não alterar itens, pagamentos ou produtos existentes.
- Não alterar descontos após o fechamento; desconto é aplicado antes do pagamento.
- Arquivar é recuperável; nunca apagar fisicamente comandas ou pagamentos.
- Manter validação de pagamento e idempotência atuais.
- Migrar o banco antes de publicar código que consulta as novas colunas.
- Não adicionar nem executar testes; fazer build/typecheck e conferência manual do fluxo.

## Review Focus

- Desconto não pode exceder subtotal + taxa nem reduzir o total abaixo do que já foi pago.
- Uma nova tentativa de pagamento com a mesma request key não duplica baixa nem altera desconto/observação.
- Comandas em aberto/aguardando pagamento não podem ser arquivadas.
- Arquivadas ficam fora do histórico normal e continuam visíveis/restauráveis na visão de arquivadas.
- Nome, celular e observação respeitam limites e formato; pagamento e itens permanecem somente leitura no histórico.

---

### Task 1: Dados do histórico

**Files:**
- Modify: `db/schema.sql`
- Create: `db/migrations/022_historico_comandas.sql`
- Modify: `src/types/index.ts`
- Modify: `src/server/comum.ts`

**Interfaces:** `Comanda` recebe `observacaoFechamento`, `arquivadaEm`, `arquivadaPor`, `dadosHistoricoEditadosEm` e `dadosHistoricoEditadosPor`; `COMANDA_SQL` lê esses campos.

- [ ] Adicionar migração idempotente para as colunas novas, sem `UPDATE` em linhas existentes.
- [ ] Atualizar schema de referência e tipos/SQL de leitura para os campos novos.
- [ ] Conferir diff e sintaxe da migração.

### Task 2: Desconto e observação no pagamento de fechamento

**Files:**
- Modify: `src/services/caixa.service.ts`
- Modify: `src/components/caixa/pagamento-dialog.tsx`
- Modify: `src/server/handlers/caixa.ts`

**Interfaces:** `NovoPagamento` aceita `desconto?: number` e `observacaoFechamento?: string`.

- [ ] Adicionar no diálogo valor de desconto em reais e observação (até 500 caracteres).
- [ ] Calcular o restante considerando desconto e pagamentos já feitos.
- [ ] Na transação, validar valores sob lock, salvar desconto e registrar pagamento; gravar observação somente quando o status passar a `fechada`.
- [ ] Incluir desconto/observação no hash idempotente e manter compatibilidade com tentativas locais antigas.
- [ ] Rodar `npm run build` e revisar o caminho de pagamento parcial/final.

### Task 3: Edição e arquivamento de histórico

**Files:**
- Modify: `src/server/handlers/comandas.ts`
- Modify: `src/server/registry.ts`
- Modify: `src/services/comandas.service.ts`
- Modify: `src/components/caixa/comanda-detalhe.tsx`
- Modify: `src/app/caixa/historico/page.tsx`

**Interfaces:** criar RPCs `editarDadosHistoricoComanda(id, nome, celular, observacao)`, `arquivarComandaHistorico(id)` e `restaurarComandaHistorico(id)`; adicionar `arquivadas?: boolean` a `FiltroHistorico`.

- [ ] Restringir edição a caixa/admin e comandas fechadas/canceladas; validar nome, celular opcional e observação.
- [ ] Restringir arquivamento/restauração a caixa/admin e status encerrados.
- [ ] Excluir arquivadas da busca normal; permitir listá-las para restaurar.
- [ ] Adicionar busca por número/nome e informação de modalidade, desconto e observação na consulta do histórico.
- [ ] Habilitar edição somente de cliente/observação no detalhe histórico; manter itens, pagamentos e desconto bloqueados.
- [ ] Adicionar ações de arquivar/restaurar com confirmação.
- [ ] Rodar `npm run build` e revisar o diff completo.

### Task 4: Banco, produção e GitHub

- [ ] Aplicar somente a migração `022_historico_comandas.sql` em produção e confirmar os campos.
- [ ] Conferir contagens de comandas, itens, pagamentos e produtos antes/depois.
- [ ] Publicar o commit nas branches `main` e `saas-multitenant`.
- [ ] Confirmar deployment READY e verificar a tela do histórico/fechamento.
