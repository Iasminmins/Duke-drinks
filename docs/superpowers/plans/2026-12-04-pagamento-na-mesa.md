# Pagamento na mesa — Implementation Plan

> **For agentic workers:** This plan is executed inline. Do not add or run tests unless the user asks.

**Goal:** Let an authorized waiter register full or partial table payments through the existing cash workflow.

**Architecture:** Add a per-establishment permission switch, validate it on the server when the role is `garcom`, and reuse the existing payment dialog/RPC so payments remain attached to the open cash register and user. The waiter page exposes direct collection while preserving the option to call the cashier.

**Tech Stack:** Next.js App Router, React Query, PostgreSQL migrations, existing RPC handlers and payment dialog.

**Spec:** `docs/superpowers/specs/2026-12-04-pagamento-na-mesa-design.md`

## Global Constraints

- Cashier and admin behavior remains unchanged.
- Waiter collection requires the admin setting and an open cash register.
- The existing `pagamentos` rows remain the source for cash summaries, reconciliation and reports.
- Partial payment must preserve the remaining balance; full payment closes the comanda using the existing logic.
- Waiters cannot open/close cash registers or reverse payments.

## Tasks

### Task 1: Permission setting and server authorization
- Add `garcom_pode_receber_pagamento` to the canonical schema and migration 020, default false.
- Read/write `garcomPodeReceberPagamento` with establishment settings, admin-only.
- Let `registrarPagamento` accept a waiter only when the setting is enabled; keep existing active-cash, amount, lock and idempotency checks.
- Add a minimal `caixaEstaAberto` RPC for waiters to see if direct collection is available, without exposing the cash drawer balance.

### Task 2: Waiter collection flow
- Show the permission switch and explanatory text in Admin → Configurações.
- Reuse `PagamentoDialog` from the waiter comanda page for both open and payment-requested commandas.
- Preserve “Chamar o caixa”; show the direct collection button only with permission and an open register.
- Invalidate waiter/cashier comanda data, cash summary and history after a successful payment; return to the waiter list after a full settlement.

### Task 3: Verify
- Run TypeScript and production build checks only; do not add or run tests unless the user requests them.
