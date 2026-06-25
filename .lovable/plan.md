## Problem

In `src/lib/payslipPdf.ts` the PDF uses jsPDF's default Helvetica font, which has no glyph for `₹` (U+20B9). Every place we print `inr(amount)` (which prefixes `₹`) the glyph is replaced by a superscript `¹` and the renderer mis-advances the cursor — producing the overlapping/garbled output you see:

- Net pay banner: `¹ 8 6 , 9 6` (the trailing `1` and spacing are eaten)
- Employer contributions Amount column: `⁷,¹⁰`, `¹0`, `²,8⁴`
- YTD Amount column: `¹,0⁵,5⁴⁹`, `⁸,0⁸⁸`

A second, smaller issue: the net-pay value is right-aligned at `W - margin - 16` with a 20pt bold font — once the ₹ glyph is fixed the number fits, but we should still guard against very large numbers pushing into the label.

## Fix

Strip the `₹` symbol from every value rendered into the PDF and prefix with the ASCII `Rs. ` instead (the column headers already say "Amount (INR)", so this reads naturally). Keep `inr()` untouched everywhere else in the app — only the PDF layer changes.

### Changes (single file: `src/lib/payslipPdf.ts`)

1. Add a tiny local helper:
   ```ts
   const rs = (n: number) => `Rs. ${inr(n).replace("₹", "").trim()}`;
   ```
2. Replace every `inr(...)` call inside `buildPayslipPdf` with `rs(...)`:
   - Earnings table rows + "Gross earnings" total
   - Deductions table rows + "Total deductions" total
   - Net pay banner amount
   - Employer PF / ESI / Gratuity accrual rows
   - YTD gross / YTD TDS rows
3. In the net-pay banner, drop the font size from `20` → `18` and add a defensive right-padding check so a 9-digit amount can never collide with the "NET PAY FOR THE MONTH" label.
4. Leave the amount-in-words line ("Rupees … only") as-is — it already uses ASCII.

No other files, no business-logic, no UI changes. The on-screen payslip in `payroll.tsx` is unaffected (it keeps using `inr()` with the ₹ symbol, which renders fine in the browser because the web font supports it).

## Verification

After the edit, regenerate a payslip from the Payroll → Run tab and confirm:
- Net pay reads e.g. `Rs. 1,86,961` with no clipped digits
- Earnings/Deductions tables show clean `Rs. 59,167` style values
- Employer contributions and YTD columns are no longer superscripted
- Nothing overlaps the "NET PAY FOR THE MONTH" label
