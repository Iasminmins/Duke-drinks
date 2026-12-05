# Prévia do Cardápio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add an admin-only, read-only preview of the published customer menu with direct editing shortcuts.

**Architecture:** Add `/admin/cardapio/visualizar`, protected by the existing admin layout. Reuse `CardapioLista`, product cards, and tenant branding data, with no comanda or ordering mutations. Add a direct link from the “O que aparece no QR?” card.

**Tech Stack:** Next.js App Router, React Query, TypeScript, existing Comandou UI components.

**Spec:** `docs/superpowers/specs/2026-11-30-preview-cardapio-design.md`

## Global Constraints

- Render only active categories and products through `getCardapio()`.
- Do not allow cart, order, waiter call, or comanda access in preview mode.
- Keep the existing real QR path `/c/[token]` unchanged.
- Restrict preview route to administrators.

## Review Focus

- Empty active menu: show the existing empty state and keep editing shortcuts available.
- Product photo absent: reuse the existing category fallback image.
- User without admin access: existing admin guard redirects or denies access.
- Multiple establishments: preview reflects the currently selected tenant session.
- Small screens: menu browsing and edit links remain usable without horizontal overflow.

---

### Task 1: Add the read-only menu preview route

**Files:**
- Create: `src/app/admin/cardapio/visualizar/page.tsx`
- Modify: `src/app/admin/areas/page.tsx`

**Interfaces:**
- Consume: `getCardapio()`, `getEstabelecimento()`, `CardapioLista`, `Logo`, `useTema` and existing UI components.
- Produce: `/admin/cardapio/visualizar`, showing active menu data, read-only product details, and editing shortcuts.

- [x] Add a direct “Visualizar cardápio” link to the existing menu guidance card in `/admin/areas`.
- [x] Create the admin route with branded header, explicit read-only notice, category/search/product list, and shortcuts to products/photos, categories, additions, and store settings.
- [x] Ensure selecting a product only opens a read-only detail view and cannot add it to an order.
- [x] Preserve loading, error, and empty states with retry/edit actions.
- [x] Review the diff and validate the route through the production build before release.
