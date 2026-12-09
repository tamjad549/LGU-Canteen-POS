# Architecture and financial definitions

## Runtime

One Express process handles `/api` and forwards other requests to Next.js. Frontend and backend share port 3000 and same-origin cookies. The React interface has role-specific workspace views and a separate receipt route. Source is JavaScript; Next.js build output is generated on the destination computer.

The app uses Knex/mysql2 with MySQL InnoDB. Migrations set up the tables; the persistent session store uses the same database. Every database connection sets its session timezone to UTC. User-facing business dates and daily token sequences use Asia/Karachi.

The printer agent is a separate, outbound-only process. It polls authenticated job endpoints, uses locally allowlisted destination keys, and submits ESC/POS bytes to TCP or the included Windows spooler adapter. Its durable local job ledger survives restart.

## Core tables

| Group | Tables and relationships |
| --- | --- |
| Access | users, user_stalls, sessions; operators are assigned to stalls |
| Menu | stalls, categories, items; each item belongs to one stall and optional category |
| Payments | payment_methods, payments, payment_corrections; one collection payment per order |
| Orders | orders, order_items, daily_sequences; unique internal ID, idempotency key, and business-date/token combination |
| Collection | tickets, collections; one ticket per order/stall, per-item collected quantities |
| Refunds | refunds, refund_items; every refund references an original payment and original order lines |
| Cash | shifts, cash_entries; immutable cash movements attached to shifts |
| Costs | expenses, stock_movements; expenses include funding and accounting treatment |
| Printing | terminals, printer_agents, printers, print_jobs, print_attempts |
| Administration | settings, audit_logs |

IDs are internal keys; public collection references are random and expose no private data. Names/prices/costs/stall attribution are snapshotted on order lines. Renaming a menu item or payment method does not rewrite existing transaction labels.

## Transaction boundaries

Checkout validates the account's open shift, current menu/stock, active payment method, discount permission, and manual payment confirmation. It recomputes totals and optionally compares the displayed total. In one transaction it assigns the daily number, stores order/items/payment/tickets, deducts tracked stock, appends cash entries and audit records, and queues automatic print jobs when that mode is selected.

Row locks protect open shifts, stock, order/refund quantities, and collection updates. Database uniqueness prevents duplicate payments and repeated idempotency keys. Deadlock retries are bounded. Financial mutations use exact integer minor units and BigInt proportional arithmetic where products might exceed safe intermediate numeric precision.

Printing starts only after the transaction commits. Claiming uses locking and a lease. Expired claims become uncertain; they are not silently resubmitted. Printer acknowledgement means transport status, not guaranteed physical paper output. Reprints preserve original entitlements.

Refunds allocate each line's remaining net/tax value using cumulative proportional rounding, so the full refunded amount cannot gain or lose rounding pennies. Refunds preserve original sales; restocking is explicit. Corrections append an audit/correction record and cannot change a closed shift's classification.

## Amount definitions

All amount fields in the database/API are integer paisa, held in BIGINT columns; PKR 100.50 is 10050. Input strings accept at most two decimal places. UI and CSV exports display PKR.

- Gross sales: sum of original item price × quantity, before discounts/tax.
- Net sales excluding tax: gross sales − discounts − refunded net sale value.
- Net tax: original tax − refunded tax.
- Recorded collections: collected payment amounts grouped by method; not additional revenue.
- Net method collection: collections through the method − refunds actually paid through it.
- Estimated COGS: snapshotted unit costs × sold quantities − cost explicitly reversed for restocked refunds.
- Estimated gross profit: net sales excluding tax − estimated COGS.
- Estimated operating profit: estimated gross profit − operating expenses.
- Food purchases: spending reported separately; not subtracted again on top of estimated COGS.
- Average order value: original tax-inclusive order total / paid order count in the selected period, before later refunds.

Cash drawer expected amount = opening float + net cash sale proceeds − cash refunds + cash additions − cash withdrawals − drawer-funded expenses + applicable reversals/corrections. Cash tendered minus change is stored as one net sale cash entry. Noncash sales and bank-funded expenses do not touch the drawer.

Sales and refunds are reported on their own event dates, so a period can have refunds without the original sale. Cashier-sales reports show original sales; payment-ledger refund actor filters refer to the employee issuing the refund, not necessarily the original cashier. Current business reports include every qualifying row even where on-screen detail tables use pagination or bounded recent lists.

## Security and boundaries

Passwords use bcrypt. Sessions use HttpOnly/SameSite cookies, CSRF tokens, origin checks, login rate limiting, and database-backed revocation. Roles and record/stall access are checked server-side. Queries are parameterized; HTML is rendered through React escaping. CSV formula-like content is neutralized. Secrets stay in local environment files.

No payment gateway, customer identity system, external wallet balance reader, multi-database sync, APK, or accounting-grade inventory valuation is included. Offline finalization is deliberately blocked. Financial records and reports are operational tools with explicit cost-estimate limitations.

On browsers exposing `document.modelContext`, read-only menu and owner collections tools are feature-detected and use the same authenticated API. No AI tool can take payment or mutate records through this optional adapter.
