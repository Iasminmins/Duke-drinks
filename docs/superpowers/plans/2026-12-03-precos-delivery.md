# Preços Loja física e Delivery — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cadastrar preços separados de Loja física e Delivery por produto, usar o preço certo nos pedidos e permitir selecionar o canal no Caixa de balcão.

**Architecture:** Persist an optional `preco_delivery` on products while preserving `preco` as the Loja física price. Return both through the existing RPCs; delivery order creation and balcão sale registration select the authoritative price server-side and persist it as the item price snapshot. The admin products page exposes channel tabs, and the sidebar makes Cardápio collapsible while keeping Adicionais as a standalone entry.

**Tech Stack:** Next.js 15, React 19, TypeScript, TanStack Query, PostgreSQL, existing RPC handlers and SQL migrations.

**Spec:** `docs/superpowers/specs/2026-12-03-precos-delivery-design.md`

## Global Constraints

- Existing `preco` remains the Loja física price.
- Delivery price is optional per product; an empty Delivery price falls back to Loja física.
- New delivery orders use Delivery pricing automatically.
- The Caixa de balcão toggle applies Loja física or Delivery pricing to the whole sale.
- Price channel is selected by the server from stored product prices; browser totals are display-only.
- Existing sales and orders retain their recorded unit price.
- Adicionais remains reachable as a standalone navigation entry.

## Review Focus

- Product without a Delivery price: use its Loja física price in Delivery and in the Delivery channel at the balcão.
- Product with a Delivery price: use that exact value in the order total and persisted item snapshot.
- Retry of an idempotent balcão sale after switching channel: treat a different channel as a different request hash.
- Existing product and order data after migration: preserve Loja física prices and historical item prices.
- Cardápio menu group on desktop/mobile and on child routes: toggle open/closed while current child remains visible when navigating.

---

### Task 1: Persist and expose both product prices

**Files:**
- Create: `db/migrations/015_preco_delivery_produtos.sql`
- Modify: `db/schema.sql`
- Modify: `src/types/index.ts`
- Modify: `src/server/handlers/cardapio.ts`
- Modify: `src/server/registry.ts`
- Modify: `src/services/cardapio.service.ts`
- Modify: `src/server/handlers/balcao.ts`
- Modify: `src/services/balcao.service.ts`

**Interfaces:**
- `Produto.precoDelivery?: number | null` represents `produtos.preco_delivery`.
- `ProdutoEstoque` includes `precoDelivery` in product lookup/listing responses.
- `salvarPrecoDelivery(ctx, produtoId, valor)` updates only the Delivery override and returns the updated `Produto`.

- [ ] **Step 1: Add nullable `preco_delivery numeric(10,2)` to the schema and a forward migration** with a nonnegative check; leave existing `preco` values untouched.
- [ ] **Step 2: Map `preco_delivery` as `precoDelivery` in `PRODUTO_SQL`, the balcão product query, and product-save read/write SQL.** Saving `null`/empty clears the optional Delivery override.
- [ ] **Step 3: Include `precoDelivery` in the balcão product service type and RPC response shape.**
- [ ] **Step 4: Run `npm run typecheck`.** Expected: exit code 0.

### Task 2: Add Loja física and Delivery tabs to Produtos

**Files:**
- Modify: `src/app/admin/produtos/page.tsx`
- Modify: `src/services/cardapio.service.ts`
- Modify: `src/components/ui/tabs.tsx` only if its existing API supports these tabs; otherwise use the page's established button styling.

**Interfaces:**
- The Delivery tab edits `precoDelivery` through the existing `salvarProduto` RPC; product rows remain associated by product ID.

- [ ] **Step 1: Add page tabs labelled `Loja física` and `Delivery`.** Keep the existing product listing and edit behavior under Loja física.
- [ ] **Step 2: In the Delivery tab, show each product and its Delivery price; provide an editable optional money input where clearing the field sets `precoDelivery` to null, and save only this field through `salvarPrecoDelivery`.** Empty means fallback to the Loja física price.
- [ ] **Step 3: Keep `precoDelivery` available in the product edit form so both price channels can be maintained when editing other product details.**
- [ ] **Step 4: Run `npm run typecheck`.** Expected: exit code 0.

### Task 3: Use Delivery prices when creating delivery orders

**Files:**
- Modify: `src/app/delivery/page.tsx`
- Modify: `src/server/handlers/pedidos.ts`

**Interfaces:**
- Existing `criarPedidoDelivery` request remains product IDs and quantities; server chooses `precoDelivery ?? preco` from the locked product row.

- [ ] **Step 1: Show the effective Delivery unit price in the new-delivery product list and calculate each line, summary, and total with `precoDelivery ?? preco`.**
- [ ] **Step 2: In `criarPedidoDelivery`, load `preco_delivery`, calculate the authoritative unit price as `precoDelivery ?? preco`, and persist that value into `itens_pedido.preco_unitario`.**
- [ ] **Step 3: Run `npm run typecheck`.** Expected: exit code 0.

### Task 4: Select Loja física or Delivery in Caixa de balcão

**Files:**
- Modify: `src/app/caixa/balcao/page.tsx`
- Modify: `src/services/balcao.service.ts`
- Modify: `src/server/handlers/balcao.ts`

**Interfaces:**
- `registrarVendaBalcao` accepts `canal: "loja_fisica" | "delivery"`.
- The default channel is `loja_fisica`.

- [ ] **Step 1: Add a Loja física/Delivery toggle to the sale summary and use the chosen channel to display suggestion prices, cart line prices, subtotal, total, and cash-change requirements.**
- [ ] **Step 2: Send the channel with `registrarVendaBalcao`; include it in `hashOperacao` so a retry with a different channel conflicts as a different request.**
- [ ] **Step 3: In the server handler, validate the channel and compute each effective price from the database: `preco` for Loja física, `precoDelivery ?? preco` for Delivery. Persist effective `preco_unitario` snapshots for each sale item.**
- [ ] **Step 4: Run `npm run typecheck`.** Expected: exit code 0.

### Task 5: Make Cardápio collapsible and move Adicionais out of the group

**Files:**
- Modify: `src/components/layout/admin-navigation.ts`
- Modify: `src/components/layout/painel-shell.tsx`

**Interfaces:**
- Extend `ItemNav` group behavior for a clickable group with children; keep existing `somenteGrupo` rendering valid for other navigation groups.

- [ ] **Step 1: Render the Cardápio group label as an accessible button with `aria-expanded`, a disclosure icon, and a click handler that expands/collapses its child links.**
- [ ] **Step 2: Initialize Cardápio expanded when the current route is one of its children, and keep the active child visible during navigation.**
- [ ] **Step 3: Move the Adicionais route from the Cardápio children to a standalone sidebar item; preserve its existing path and page.**
- [ ] **Step 4: Run `npm run typecheck`.** Expected: exit code 0.

### Task 6: Final project verification

**Files:**
- No additional files.

- [ ] **Step 1: Run `npm run typecheck`.** Expected: exit code 0.
- [ ] **Step 2: Run `npm run build`.** Expected: exit code 0.
- [ ] **Step 3: Review the diff against the approved spec** for channel labels, fallback behavior, server-side pricing, item price snapshots, and navigation behavior.
