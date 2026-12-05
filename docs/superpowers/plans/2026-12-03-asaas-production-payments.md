# Asaas Production Payments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add monthly subscription payments to Comandou through Asaas for credit card, Pix, and boleto, with reliable webhook-driven access control and a 7-day grace period.

**Architecture:** Keep Asaas calls on the server, associate one Asaas customer/subscription with each `grupo_id`, and store webhook event IDs for idempotent processing. Use Asaas hosted recurring Checkout for credit card, direct recurring subscriptions for Pix and boleto, and update each tenant in the group only from verified payment events.

**Tech Stack:** Next.js 15 App Router, TypeScript, PostgreSQL (`pg`), existing RPC registry, Vercel environment secrets, Asaas REST API.

**Spec:** `docs/superpowers/specs/2026-12-03-asaas-production-payments-design.md`

## Global Constraints

- Price is R$139/month for the first establishment and R$120/month per additional establishment.
- Show three price cards on the subscription page: 1 establishment at R$139/month, 2 at R$259/month, and 3 at R$379/month; show the R$120/month additional-establishment rule for quantities above 3.
- The 14-day trial remains in place; the first payment is due at its end.
- Only a group administrator can start or manage billing.
- Quantity and price changes apply at the next billing cycle without prorating the current cycle.
- Keep access through the paid-through date plus 7 calendar days; block after the grace period until payment is confirmed.
- Never delete company data because of overdue or cancelled payment.
- Cancellation stops future renewals; access remains through the paid period and the normal grace period.
- Do not store card number, expiry, or CVV in Comandou. Never activate access from the Checkout return URL alone.
- Production credentials stay in server-side environment secrets. Do not initiate charges during deployment work.
- Do not add or run tests unless the user asks to test or verify the implementation.

## Review Focus

- Duplicate Asaas events or both `PAYMENT_CONFIRMED` and `PAYMENT_RECEIVED` for one charge must not extend `pago_ate` twice.
- The 7-day grace period is calculated from the charge due date; the 8th overdue day blocks access without deleting data.
- A group with multiple tenants is billed once at the group price, and independent groups remain separate.
- A successful browser redirect without a verified payment event must leave the subscription pending.
- Missing/mismatched production secrets or an Asaas timeout must not create an untracked duplicate subscription.

---

### Task 1: Persist group billing and webhook events

**Files:**
- Create: `db/migrations/016_asaas_billing.sql`
- Modify: `src/server/tenant.ts`
- Modify: `src/server/handlers/acesso.ts`

**Interfaces:**
- Produces table `assinaturas_asaas` keyed by `grupo_id`, with Asaas customer/subscription IDs, payment method, amount, and cycle dates.
- Produces table `asaas_webhook_eventos` keyed by Asaas event ID, storing event type, resource ID, receipt/processing timestamps, and processing error (no full payer/card payload).
- Produces table `asaas_pagamentos` keyed by Asaas payment ID, storing its group, subscription, due date, current payment state, and paid-through date so different events for one charge never extend access twice.
- `situacao(tenant)` includes a seven-calendar-day grace after `pagoAte`; data stays intact regardless of status.

- [ ] Create the migration with foreign keys to `grupos_estabelecimentos`, unique external IDs, indexes for group/customer/subscription lookups, event idempotency, and per-payment state.
- [ ] Update `situacao` so an unpaid tenant remains available through seven calendar days after `pagoAte` and blocks on day 8; do not add delete/archive behavior.
- [ ] Add a server helper that updates `status` and `pago_ate` for every tenant sharing one `grupo_id` after payment is confirmed.

### Task 2: Add the server-side Asaas client

**Files:**
- Create: `src/server/asaas.ts`
- Modify: `.env.example` (if present; otherwise create it)

**Interfaces:**
- `asaasRequest<T>(path: string, init?: RequestInit, timeoutMs?: number): Promise<T>` uses `ASAAS_API_KEY`, production base URL `https://api.asaas.com/v3`, `access_token`, `Content-Type`, and `User-Agent` headers.
- Add operations for customer lookup/creation, hosted recurring Checkout, direct monthly subscription creation for `PIX`/`BOLETO`, payment retrieval, subscription update, and subscription cancellation.
- Required secrets: `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN` (32–255 chars, no whitespace, distinct from the API key).

- [ ] Implement a server-only request helper with timeout/error normalization and no secret or card data in logs.
- [ ] Implement customer reuse keyed by the billing group's responsible email and `externalReference=grupo_id`.
- [ ] Implement credit card Checkout with `chargeTypes: ["RECURRENT"]`, `billingTypes: ["CREDIT_CARD"]`, monthly cycle, server-calculated amount, and first due date at the end of the trial.
- [ ] Implement Pix and boleto subscriptions with `billingType` selected by the admin and the same cycle/amount/date rules; return the first payment instructions without marking the group paid.
- [ ] Guard subscription creation against duplicate submissions/timeouts by persisting the pending operation and reconciling with Asaas before retrying.

### Task 3: Add authenticated, idempotent webhook handling

**Files:**
- Create: `src/app/api/asaas/webhook/route.ts`
- Create or modify: `src/server/handlers/asaas-webhook.ts`

**Interfaces:**
- `POST /api/asaas/webhook` reads the Asaas JSON envelope and checks header `asaas-access-token` against `ASAAS_WEBHOOK_TOKEN` using a constant-time comparison.
- `processAsaasEvent(event): Promise<void>` persists the unique event ID and applies its business update once.

- [ ] Reject missing/invalid webhook authentication without processing the event.
- [ ] Persist supported events before returning 200; treat duplicate event IDs as already accepted.
- [ ] Upsert `asaas_pagamentos` by payment ID; map `PAYMENT_CONFIRMED`/`PAYMENT_RECEIVED` to that same record and advance paid-through once from the cycle due date.
- [ ] Map `PAYMENT_OVERDUE` to the due-date-based grace state; keep group records and all tenant data.
- [ ] Record refunds/chargebacks for support review; restore normal access only when a later verified payment/dispute-resolution event warrants it.
- [ ] Associate payment events using the stored Asaas subscription/group mapping; ignore unknown resource IDs safely and log a sanitized diagnostic.

### Task 4: Connect the customer billing flow

**Files:**
- Modify: `src/app/assinatura/page.tsx`
- Modify: `src/services/plataforma.service.ts`
- Modify: `src/server/registry.ts`
- Modify: `src/server/handlers/acesso.ts`
- Modify: `src/app/api/rpc/[fn]/route.ts`

**Interfaces:**
- Add RPC `iniciarAssinatura(metodo: "CREDIT_CARD" | "PIX" | "BOLETO"): Promise<{ url?: string; invoiceUrl?: string; pixQrCode?: string; status: "pendente" }>`.
- The operation requires `admin`, resolves the tenant's `grupo_id`, calculates the current group price on the server, and returns only the payment URL/instructions.

- [ ] Add three selectable price cards to `/assinatura` for 1 (R$139/month), 2 (R$259/month), and 3 (R$379/month) establishments; explain R$120/month per additional establishment above three.
- [ ] Add payment-method selection and an “Assinar” action to `/assinatura`; show `pendente` after initiating Checkout/charge.
- [ ] Redirect to hosted Asaas Checkout for credit card; render Pix/Boleto payment instructions for those methods.
- [ ] Add success/cancel/expired return states that display “aguardando confirmação” until a webhook confirms payment.
- [ ] Ensure `iniciarAssinatura` remains callable while the group is in trial or blocked, and only admins can use it.
- [ ] Remove the WhatsApp-only contract/renewal path while preserving the support contact for billing help.

### Task 5: Apply billing changes at the next cycle and document production setup

**Files:**
- Modify: `src/server/handlers/acesso.ts`
- Modify: `src/server/handlers/plataforma.ts` (only where linked group counts or admin management require it)
- Create: `docs/asaas-producao.md`

**Interfaces:**
- Group price always comes from `precoProfissionalPorQuantidade(tenantCount)`; browser-supplied price is ignored.
- `ASAAS_WEBHOOK_TOKEN` is independent of `ASAAS_API_KEY` and must match the token entered in the Asaas Webhook settings.

- [ ] When group size changes, update the Asaas subscription amount for future charges only; do not prorate or rewrite the current paid-through date.
- [ ] Ensure cancelling the Asaas subscription stops renewals but leaves tenant access status eligible through the paid-through date plus seven days; do not set local `cancelado` in a way that blocks earlier, and preserve data.
- [ ] Document Vercel secrets (`ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`), final webhook URL `https://<production-domain>/api/asaas/webhook`, and the exact Asaas events to enable: Checkout completion, subscription lifecycle, payment confirmed/received/overdue/refunded/chargeback.
- [ ] Document that webhook URL configuration follows deployment and that the production key/token must never be pasted into chat or committed.
