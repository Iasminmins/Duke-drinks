# Caixa e Atendimento por sessão Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep active and awaiting-payment commands visible independently of cash status, while operational closed-command lists show only closures from the current cash session.

**Architecture:** Keep existing active-command RPC semantics for QR/cart and other callers. Add a scoped Attendance query that combines active/awaiting commands with closures since the open cash session, and change the cash list query to use the open session boundary. Refresh the operational queries and invalidate them after opening/closing cash.

**Tech Stack:** Next.js App Router, React Query, TypeScript RPC registry, PostgreSQL.

**Spec:** `docs/superpowers/specs/2026-12-05-caixa-atendimento-por-sessao-design.md`

## Global Constraints

- Preservar dados atuais de comandas e produtos.
- Não fechar ou cancelar comandas automaticamente ao fechar o caixa.
- Pagamentos continuam vinculados ao caixa em que foram registrados.
- Fechamentos operacionais são limitados à sessão atual; o Histórico mantém sessões anteriores.
- Não alterar consumidores existentes da consulta de comandas ativas.
- Não adicionar testes automatizados; executar build de produção para validar compilação.

## Review Focus

- Caixa fechado com comandas abertas/aguardando: pendências continuam visíveis e valores recebidos não são confundidos com venda da sessão.
- Nova sessão após uma sessão anterior: fechadas anteriores não aparecem como fechadas da sessão atual.
- Sessão no limite do instante de abertura: usar `fechada_em >= caixas.aberto_em` para incluir fechamento ocorrido na sessão.
- Caixa abre/fecha noutro ecrã: React Query atualiza sessão e lista sem navegação manual.
- Atendimento sem caixa aberto: chamadas e pedidos de conta continuam visíveis, sem fechadas de sessão anterior.

---

### Task 1: Query de atendimento delimitada pela sessão

**Files:**
- Modify: `src/server/handlers/mesas.ts`
- Modify: `src/server/registry.ts`
- Modify: `src/services/mesas.service.ts`

**Interfaces:**
- Produces `listarComandasAtendimento(): Promise<ComandaDetalhada[]>` for staff roles `garcom` and `caixa`.
- Returns `aberta` and `aguardando_pagamento` commands regardless of cash state, plus non-archived `fechada` commands where `fechada_em >=` the currently open cash `aberto_em`; if no cash is open, returns no closed commands.

- [x] Add the dedicated query without changing `listarComandasAtivas` consumers.
- [x] Register and expose the typed service function.
- [x] Inspect the SQL boundary, tenant scoping, ordering, and role check.

### Task 2: Session scope in Caixa list

**Files:**
- Modify: `src/server/handlers/comandas.ts`
- Modify: `src/app/caixa/page.tsx`

**Interfaces:**
- Change the existing cashier-list behavior to return open/awaiting commands globally and closed commands only for an open cash session after `aberto_em`.
- Preserve `StatusComanda` return shape and payment/command data.

- [x] Replace calendar-day/last-24-hour operational closure selection with the current-session boundary; keep historical date filtering in History unchanged.
- [x] Remove or adapt the date selector from the session-bound Caixa view.
- [x] Configure periodic refetch and show useful empty states when the cash is closed.
- [x] Verify closure counters and current selection update correctly when session state changes.

### Task 3: Atendimento live status and session closures

**Files:**
- Modify: `src/app/garcom/page.tsx`

**Interfaces:**
- Use `listarComandasAtendimento` with its own React Query key.
- Add a `Fechadas` filter while preserving `Todas`, `Chamando`, and `Pediu a conta` behavior.

- [x] Add closed status to Attendance cards and filter counts; retain pending command visibility with no cash open.
- [x] Configure periodic refetch so waiter calls, account requests, and cash closures appear across devices.
- [x] Ensure closed cards are display-only and do not expose active-command deletion/action controls.

### Task 4: Cash lifecycle refresh and production verification

**Files:**
- Modify: `src/app/caixa/dia/page.tsx`

- [x] Invalidate `caixa-aberto`, `comandas-caixa`, and `comandas-atendimento` after successful open or close.
- [x] Run `git diff --check` and `npm run build`.
- [x] Review final diff to confirm no data migration or destructive DB operation.
- [ ] Commit the explicit feature files and spec/plan, push the authorized production branches, and confirm deployment status.

## Execution review

- Final review: self-review by the implementer; separate reviewer delegation is unavailable for this run.
- No automated tests were added or run; production build and TypeScript validation passed.
- Reviewed session boundaries, no-open-cash behavior, archived records, and unchanged shared active-command consumers.
