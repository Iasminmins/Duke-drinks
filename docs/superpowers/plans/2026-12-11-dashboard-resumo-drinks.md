# Resumo de Drinks no Dashboard — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a dedicated dashboard tab that reports sales from the Drinks category for the selected date range.

**Architecture:** Add an admin-only report RPC that aggregates completed command and counter-sale line items in the Drinks category. Reuse the dashboard's period controls and render totals, per-product sales, and a period trend in a separate tab.

**Tech Stack:** Next.js App Router, React, TanStack Query, Recharts, TypeScript, Neon/PostgreSQL.

**Spec:** `docs/superpowers/specs/2026-12-11-dashboard-resumo-drinks-design.md`

## Global Constraints

- The report includes products whose current category name is `Drinks`, case-insensitive and trimmed.
- Count only items in closed commands and completed counter sales; exclude canceled items and incomplete sales.
- Use `America/Sao_Paulo`, matching the existing dashboard reports.
- Use the dashboard's existing date and grouping controls.
- Do not add or run tests unless requested.

## Review Focus

- No sales in the period produces zero totals and a clear empty state.
- An unavailable Drinks category hides or explains the tab without breaking general dashboard views.
- Changing the date range refreshes every drink metric and chart.
- Canceled order items and non-completed counter sales are excluded.
- Category changes follow the product's current category, as sales rows do not store a category snapshot.

---

### Task 1: Drinks sales report endpoint

**Files:**
- Modify: `src/server/handlers/relatorios.ts` — admin-only SQL aggregation.
- Modify: `src/server/registry.ts` — register the report RPC.
- Modify: `src/services/relatorios.service.ts` — typed client call.
- Modify: `src/types/index.ts` — report result shape.

**Interface:** `getResumoDrinks(de, ate, agrupamento)` returns whether the Drinks category exists, total quantity, total item revenue, sales grouped by product (quantity and revenue), and quantity grouped by day or month for the selected range.

- [ ] Add the report result type and service function.
- [ ] Add the admin-only handler that unions closed-command items and completed counter-sale items, filters by the current Drinks category, and groups totals by product and period.
- [ ] Register the RPC and ensure missing category returns an explicit unavailable state with zeroed data.

### Task 2: Dedicated dashboard tab

**Files:**
- Modify: `src/app/admin/page.tsx` — add the Drinks tab, query, KPIs, trend chart, and per-product breakdown.

**Consumes:** `getResumoDrinks(de, ate, modo)` from Task 1.

- [ ] Add a separate Drinks tab alongside the existing General and Delivery tabs.
- [ ] Reuse the existing period selector and refresh data when its date range changes.
- [ ] Show total quantity, item revenue, quantity by drink, and a day/month trend appropriate to the selected range.
- [ ] Add loading, error, unavailable-category, and no-sales states.
- [ ] Review the dashboard behavior manually and run `npm run typecheck` plus `npm run build`.
