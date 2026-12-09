# Daily user guide

## Owner setup

1. Sign in using the owner created by `npm run setup`.
2. Under **Menu & stalls**, create the physical stalls, optional categories, and food items. Price is required; estimated unit cost is optional. Unknown costs remain blank and are disclosed in profit estimates.
3. For items with limited quantities, enable tracking and use **Stock** to add the quantity with a reason. Each sale deducts quantity; normal availability switches remain available for untracked items.
4. Create individually named accounts in **Team access**. Assign stall operators only the stalls they serve.
5. Configure payment names under **Menu & stalls → Payment methods**. Cash stays active; wallet/bank names can be added, renamed or deactivated. Existing transaction labels are preserved.
6. Choose receipt options, paper width, collection mode, and any tax/discount limits in **Settings**. Paper collection and zero tax are the defaults.
7. Pair automatic printers if needed. Test printing before serving customers.

## Cashier: take an order

1. Select **Order puncher**, choose your physical counter, and open your shift with the counted opening cash.
2. Tap food buttons, adjust quantities, and enter notes where needed. Check the total with the customer.
3. Select a payment method explicitly. For cash enter the amount received and return the shown change.
4. For Easypaisa/JazzCash/bank/custom app payments, independently check the receiving account. Mark the confirmation checkbox only after receipt is checked. An optional reference can help later reconciliation. Customer screenshots alone are not automatic payment verification.
5. Choose Browser or Automatic printer agent and press **Pay & Print** once.
6. Give the customer the receipt and correct stall slips. The successful order dialog shows the original saved token and order number.

If the request times out, the checkout remains pending. Use **Check saved order**; if not found, retry the original request. Do not take payment again or start a new order merely because paper did not emerge. The application protects repeated submissions using the same persisted checkout key.

Cashiers can see their own permitted orders and shifts. They cannot change menu prices, see owner profit reports, or administer employees.

## Stall collection

**Paper mode:** retain or mark the stall's slip when handing over food. The application intentionally does not claim digital verification of handover.

**Digital mode:** open Stall collection, enter the printed reference or scan it with a keyboard-style scanner, inspect the items, and press Collect for the quantities handed over. Scanning only finds the ticket; confirmation is separate. The API rejects repeat collection and refunded remaining quantities. The Samosa operator cannot redeem a Biryani ticket without that stall assignment.

Direct camera scanning is not implemented; manual entry and keyboard scanners are supported. The QR carries the opaque reference, not payment details or login access. Reprinted codes identify the same entitlement.

## Corrections and refunds

Find a sale in **Orders & receipts**. Reprints require a reason and retain original order/ticket identifiers.

An owner can correct a mistaken payment method while the original shift is open and before refunds. The original method/details are recorded in the correction/audit tables; only the appropriate drawer receives the adjustment. Closed shifts remain locked.

For a refund, select original item quantities, reason, and the method actually used to return money. The owner account records approval, including when the refund method differs from the original method. Cash refunds require the owner's own open shift. Noncash refunds are manual records; the owner must execute the actual money transfer separately. Cumulative refunds cannot exceed the purchased quantities or paid amount.

Select restocking only if refunded food can be resold. Without restocking, the estimated cost remains consumed even though revenue is refunded.

## Expenses and owner money movements

Under **Expenses**, enter category, amount, description, date/time, actual payment method, and funding source.

- Drawer-funded expense: reduces the selected open shift's cash.
- Bank/wallet-funded expense: does not change a physical drawer.
- Other owner funds: records spending without changing the cashier's drawer.
- Food purchases: shown as spending, separate from estimated item costs.
- Operating expenses: reduce estimated operating profit.

Do not also record an expense as a cash withdrawal. **Cash in / out** is for added floats, owner withdrawals, or other explained non-expense movements. Owner withdrawals are not operating expenses. Reverse incorrect expenses with a reason; original records remain visible.

## End of shift and reports

In **Shifts & cash**, count the drawer and close the shift. The app records expected cash, actual count, and shortage/excess. Shift details separately show collections and refunds for each method.

**Payment collections** shows gross collections, refunds through each method, and net recorded collections. A refund in a different period is counted on its refund date. A refund may make a method's daily net total negative. These are not live wallet balances.

**Reports** uses Pakistan business dates and includes item/stall sales, expenses, and cost-based estimates. A missing-cost warning means profit estimates are incomplete. Exports use PKR amounts, while internal APIs store integer paisa.

Resolve pending checkout/print issues, close shifts, and back up the database before ending the day. Protect all owner logins and periodically review the audit log.
