# Mobile Polish Specification

## Goal

Make the existing Comandou interface comfortable to use on phones starting at 320 px wide, with clear controls, no page-level horizontal scrolling, and layouts adapted to small screens.

## Scope

- Preserve the existing visual system and desktop layouts.
- Keep the mobile navigation title readable and status indicators compact.
- Present cashier comanda items without forcing a wide table.
- Make KDS stage selection and controls visible on phones and narrow tablets.
- Keep the dashboard cashier shortcut readable at phone widths.
- Verify delivery, client lookup, comanda, cashier, dashboard, navigation, and production screens at 320 px and 390 px.

## Acceptance

- No page-level horizontal overflow from 320 px through 430 px on audited routes.
- No important action or status label is clipped at phone widths.
- KDS users can switch stages without scrolling through all three stages.
- Cashier comanda item details and quantity controls remain readable and reachable.
- Existing desktop layouts remain intact at desktop widths.
- Automated typecheck/build and existing tests pass.
