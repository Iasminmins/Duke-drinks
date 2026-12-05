# Mobile Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Comandou app clear and usable on phone screens from 320 px wide.

**Architecture:** Reuse the current responsive Tailwind system and keep desktop layouts. Adapt shared navigation, cashier item presentation, dashboard shortcut, and KDS stage layout for small screens.

**Tech Stack:** Next.js 15, React 19, Tailwind CSS, TypeScript, browser viewport checks.

**Spec:** `docs/superpowers/specs/2026-12-01-mobile-polish-spec.md`

## Global Constraints

- Preserve existing desktop behavior and visual language.
- Do not add runtime dependencies.
- Ensure no page-level horizontal overflow at 320 px through 430 px on audited routes.
- Keep every primary mobile action reachable and legible.

## Review Focus

- Narrow screens can expose overflow in action rows, tables, and toolbars; verify the document width and affected controls at 320 px.
- KDS stages can hide controls or cards when stacked; verify stage switching and action access at 390 px.
- Shared header controls can crowd page titles; verify checkout and nested admin routes at 320 px.
- Forms can push their summary below long product lists; verify delivery entry and order totals at 390 px.
- Responsive changes must preserve wide layouts; verify dashboard, KDS, and checkout at 1280 px.

### Task 1: Shared header and dashboard shortcut

**Files:** `src/components/layout/painel-shell.tsx`, `src/components/layout/admin-shell-global.tsx`, `src/app/caixa/layout.tsx`, `src/app/admin/page.tsx`

- [ ] Show only the current breadcrumb on phones and make the cash status compact.
- [ ] Keep the dashboard cashier shortcut on one readable row at phone width.
- [ ] Verify 320, 390, and 1280 px screenshots and document widths.

### Task 2: Comanda item layouts

**Files:** `src/components/caixa/comanda-detalhe.tsx`, `src/app/garcom/comanda/[numero]/page.tsx`

- [ ] Use a compact, readable mobile item layout for cashier comandas and wrap action rows on waiter comandas.
- [ ] Preserve quantity editing, item status, totals, and desktop table presentation.
- [ ] Verify item totals and editing controls at 320 and 390 px without page-level overflow.

### Task 3: KDS phone and tablet layout

**Files:** `src/components/kds/kds-board.tsx`

- [ ] Reflow KDS header controls and add stage tabs below the wide-screen breakpoint.
- [ ] Keep the active stage scrollable and all status counts/actions visible.
- [ ] Verify at 320, 390, 768, and 1280 px.

### Task 4: End-to-end mobile verification

**Files:** Existing project routes and tests.

- [ ] Run `npm run typecheck` and `npm test`.
- [ ] Sweep audited routes for page overflow at 320 and 390 px.
- [ ] Capture the key phone states and verify desktop layout remains stable at 1280 px.
