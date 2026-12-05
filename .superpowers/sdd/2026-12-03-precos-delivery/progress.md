# SDD ledger — plan: docs/superpowers/plans/2026-12-03-precos-delivery.md

Ruling: implement in the existing `saas-multitenant` checkout — it contains broad uncommitted product/delivery work needed by this feature and the requested files overlap those edits, while a new checkout would omit them — cost if wrong: this feature shares the existing working branch rather than a clean isolated checkout.

Pre-flight: Task 1 → Task 2/3/4, `Produto.precoDelivery` and `produtos.preco_delivery` are the shared model; inspected `PRODUTO_SQL`, product save SQL, the public cardápio and delivery order handler, and the balcão product RPC. The approved spec governs fallback to Loja física.

Ruling: keep the legacy request-hash shape for Loja física and include an explicit `canal` only for Delivery — why: old clients may retry a Loja física sale using a key whose stored hash predates channels, and delivery still hashes differently from physical sales — cost if wrong: hashes do not contain the literal physical channel value, though it remains the validated default.

Task 1: complete (migration/schema/type/RPC work present; `npm run typecheck` → exit 0 after Tasks 1–5 were implemented)
Task 2: complete (Products tabs and editable Delivery values present; `npm run typecheck` → exit 0 after Tasks 1–5 were implemented)
Task 3: complete (new delivery order uses the stored effective price; `npm run typecheck` → exit 0 after Tasks 1–5 were implemented)
Task 4: complete (balcão UI and server pricing uses selected channel; `npm run typecheck` → exit 0 after Tasks 1–5 were implemented)

Task 5: complete (Cardápio group is collapsible; Adicionais is a standalone nav item; `npm run typecheck` → exit 0)

Final verification: `git diff --check` → no whitespace errors; `npm run typecheck` → exit 0; `npm run build` → exit 0.

Ruling: add a focused `salvarPrecoDelivery` RPC instead of reusing `salvarProduto` in the price tab — why: a Delivery-only edit should not overwrite unrelated product fields from a stale list snapshot — cost if wrong: one extra service/handler endpoint to maintain.

Final: fixed duplicate Adicionais child link — removed it from Cardápio; kept its standalone route.
Final: fixed stale product write risk — inline Delivery edit updates only `preco_delivery` by product ID.
Final: fixed rounding mismatch — browser now rounds each line like the server in both order forms.
Final: fixed blank Delivery price handling — clearing the optional price stores null and falls back to Loja física; typed zero remains an explicit zero price.
Final: minor (deferred): when the overall desktop sidebar is collapsed, its Cardápio icon cannot display child links; expand the sidebar to use the child menu.

Final verification after fix pass: `npm run typecheck` → exit 0; `npm run build` → exit 0; `git diff --check` → no whitespace errors (Git emitted LF/CRLF notices).
Final review: complete — fresh reviewer, one fix pass; minor deferred above.
