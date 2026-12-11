# QR Codes de Consulta do Cardápio por Mesa — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give each active table a QR code that opens the read-only menu, with individual and all-table print views.

**Architecture:** Add a public table-menu route that fetches the published menu and renders the existing read-only menu component. Add table QR controls in the admin list and a print route that renders active tables as labeled QR cards. Reuse existing QR rendering and dynamic-origin patterns.

**Tech Stack:** Next.js App Router, React, TypeScript, TanStack Query, `qrcode.react`, existing menu and table services.

**Spec:** `docs/superpowers/specs/2026-12-11-qrs-cardapio-mesas-design.md`

## Global Constraints

- Public QR pages are view-only and must not create or load a comanda.
- QR destinations use `urlDoTenant(slug)`; never hard-code localhost or point anonymous customers at the platform domain.
- Use published menu data and active tables only.
- Preserve existing table edit and delete behavior.
- Do not add or run tests unless requested.

## Review Focus

- Scanning a table QR must never invoke `entrarPorQr`, cart actions, or order mutations.
- The public page must load the correct tenant's brand and menu.
- Inactive tables must not appear in the all-table printout.
- QR URLs must resolve to the correct tenant subdomain in local and production use.
- Print styling must keep each table label paired with its own QR.

---

### Task 1: Public menu route and printable table QRs

**Files:**
- Create: `src/app/mesa/[numero]/page.tsx` — public read-only menu for a table.
- Create: `src/app/imprimir/mesas/page.tsx` — printable QR cards for active tables.
- Modify: `src/app/admin/mesas/page.tsx` — individual QR preview/print and link to all-table print.
- Reuse: `src/components/cliente/cardapio-somente-visualizar.tsx`, `src/components/comanda-qr.tsx` conventions, and `src/services/mesas.service.ts`.

**Interfaces:**
- Public table route accepts a positive table number in its path and renders brand, table identification, and the published menu in view-only mode.
- QR value for table `n` is `${urlDoTenant(marca.slug)}/mesa/${n}`.
- Print page queries active tables using `listarMesas()` and renders one labeled QR per active table.

- [x] Add the public route using the established tenant/menu loading patterns; do not load comanda or order state.
- [x] Add an individual QR action to each active table and a link to the all-table print page.
- [x] Add print page QR cards with table numbers and print-specific styling.
- [x] Check the new routes in the production build; confirm the public page has no comanda or order actions.

**Ruling:** Use the canonical tenant subdomain from `urlDoTenant(marca.slug)` rather than the current origin. An anonymous visitor on the platform root has no tenant session, so the current origin cannot resolve the menu to the correct shop.
