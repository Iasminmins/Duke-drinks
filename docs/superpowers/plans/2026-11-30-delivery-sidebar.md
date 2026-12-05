# Menu administrativo e Delivery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Personalizar a navegação administrativa por estabelecimento e adicionar registro, acompanhamento e relatório de pedidos de Delivery.

**Architecture:** Persistir abas ocultas na configuração do estabelecimento e filtrar apenas a navegação admin no shell. Delivery usa comandas e itens de pedido existentes com metadados novos, para manter produção e recebimento no caixa já existente.

**Tech Stack:** Next.js App Router, React Query, TypeScript, PostgreSQL via RPC autenticada.

**Spec:** `docs/superpowers/specs/2026-11-30-delivery-sidebar-design.md`

## Global Constraints

- Preferência de abas afeta somente a navegação administrativa.
- Configurações nunca pode ser escondida.
- Delivery cria pedidos compatíveis com o KDS e com o caixa existente.
- Não incluir checkout público ou cobrança online.

## Review Focus

- Configurações continua acessível com qualquer configuração de abas — validar filtro e interface.
- Links de funcionários continuam intactos — verificar aplicação do filtro somente no admin.
- Pedido sem endereço/telefone inválido — validar no handler de criação.
- Status inválido ou comanda que não é delivery — validar no handler de transição.
- Ranking vazio e datas sem resultado — exibir estado vazio sem falha.

---

### Task 1: Preferências da navegação administrativa

**Files:** `db/migrations/011_menu_admin.sql`, `src/types/index.ts`, `src/server/handlers/acesso.ts`, `src/components/layout/painel-shell.tsx`, `src/app/admin/configuracoes/page.tsx`

- [ ] Criar coluna tenant-scoped idempotente `abas_ocultas_admin text[] not null default '{}'`.
- [ ] Incluir preferência em `Estabelecimento`, leitura e salvamento; validar hrefs conhecidos e sempre remover `/admin/configuracoes` do conjunto oculto.
- [ ] Aplicar ocultação somente quando `usuario.papel === 'admin'`; filtrar filhos e grupos vazios.
- [ ] Adicionar seção de switches em Configurações e salvar junto ao estabelecimento, preservando os demais campos.
- [ ] Conferir o resultado no TypeScript/build.

### Task 2: Delivery integrado a comandas e produção

**Files:** `db/migrations/012_delivery.sql`, `src/types/index.ts`, `src/services/pedidos.service.ts`, `src/server/handlers/pedidos.ts`, `src/server/registry.ts`, `src/components/layout/admin-navigation.ts`, `src/components/layout/admin-shell-global.tsx`, `src/app/delivery/page.tsx`, novos componentes de Delivery.

- [ ] Criar migração para tipo/endereço/status de entrega em comandas e incluir `delivery` na origem dos pedidos.
- [ ] Adicionar RPC de criação de pedido delivery com validação de admin/caixa/garçom, cliente, telefone, endereço, itens, adicionais e estoque; criar comanda + pedido em transação.
- [ ] Adicionar RPC de listagem com itens/totais, transição de status validada e ranking de produtos no período.
- [ ] Registrar handlers no RPC e incluir Delivery na navegação administrativa e breadcrumbs.
- [ ] Criar interface responsiva para entrada do pedido, pesquisa, filas de status, link para o caixa e ranking.
- [ ] Conferir `npm run build` e revisar `git diff` sem alterar dados existentes.
