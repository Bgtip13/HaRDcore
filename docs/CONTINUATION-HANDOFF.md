# HaRDcore continuation handoff

The user is building a commercial self-hosted HR/payroll product named HaRDcore. Deployment target: one customer installation = one Next.js app on Vercel + one dedicated Convex deployment. License model: subscription and lifetime. User asked to proceed without routine status reports or confirmation.

## Stack

Next.js 15 App Router, React 19, TypeScript, Convex, Convex Auth Password provider, Tailwind CSS v4, SheetJS.

## Implemented in this source snapshot

- Login/owner signup flow, initial company setup, auth gate.
- Convex schema and server authorization helper.
- Company bootstrap with default employment statuses.
- Company profile settings.
- Membership roles and invitation token workflow; owner can invite HRD/finance/viewer and enable/disable members.
- CRUD server functions and UI for positions, employment statuses, employees.
- Attendance, incentives, overtime, deductions, BPJS server functions; attendance and transaction input UIs.
- Excel templates and Import Center for Karyawan, Jabatan, Aturan Status, Absensi, Insentif, Lembur, Potongan, BPJS. Preview, client validation, batches <=200, server row validation, skip duplicates, row result report.
- Draft payroll calculation, period lifecycle draft/review/approved/locked, manual tax override, period detail, Excel export, print-to-PDF fallback, payslip record generation and listing.
- Dynamic dashboard queries.
- PPh 21 configuration page; current annualized progressive engine follows the user's requested formula, but is not a complete TER implementation.

## Important gaps / cautions

- Dependency install timed out in the artifact environment. No npm build/typecheck/lint or Convex deployment has been verified. Run `npm install`, `npx convex codegen`, `npm run typecheck`, `npm run lint`, `npm run build` in a network-enabled environment.
- Convex `_generated` files in the project are bootstrap placeholders; regenerate them with Convex CLI.
- Password reset/change email workflow not implemented.
- Automatic official holiday calendar, logo upload, complete tax TER/reconciliation, 2026 PPh 21 DTP eligibility, full PDF payslip and mass email, licensing, backup/restore, and complete audit coverage remain.
- Current UI uses some prompt/confirm interactions and should be polished before release.
- Do not claim production-ready or legally compliant until checklist in `docs/RELEASE-GAPS.md` is complete.

## Critical PPh 21 research

The user's requested annualized progressive monthly formula differs from the standard current withholding mechanism for permanent employees. DJP describes TER monthly for months other than the final tax period and Pasal 17 annual reconciliation in the final period. Official references:
- PP 58/2023: https://www.pajak.go.id/id/peraturan/PJd4P0BdM8-58-tahun-2023
- PMK 168/2023: https://jdih.kemenkeu.go.id/dok/pmk-168-tahun-2023/summary
- DJP explanation: https://www.pajak.go.id/id/siaran-pers/perhitungan-pph-21-lebih-mudah-berikut-ketentuannya
- PMK 105/2025 is a 2026 PPh 21 DTP incentive, not a replacement for the base withholding rules: https://www.jdih.kemenkeu.go.id/dok/pmk-105-tahun-2025/summary

Implement TER categories A/B/C and annual reconciliation before commercial payroll use. Treat the current PPh calculation as provisional/custom only.

## Continuation pass — 2026-12-03

Correctness fixes applied to the payroll foundation:
- Manual PPh 21 edits now update the payroll-period deduction and net totals at the same time as the employee payroll item; edits reject fractional/unsafe/negative rupiah values and log the before/after delta.
- Sick-attendance deduction now applies only when the sick attendance record has no note, matching the company setting label "Sakit tanpa surat dokter". The shared payroll helper uses the same `sickWithoutNote` count contract.
- Payroll calculation now selects the tax configuration effective no later than the payroll period end, instead of blindly selecting the newest version (which could be future-dated). The review gate uses the same period-aware configuration lookup.
- Static TypeScript/TSX parser check: 44 files parsed, zero syntax diagnostics.
- Dependency installation was retried but timed out in this runtime. Therefore no npm typecheck, ESLint, Next build, Convex codegen, or deployment is claimed as passed. Generated Convex bindings remain bootstrap placeholders.


## Tax engine groundwork — 2026-12-03 (continued)

Added `src/lib/indonesia-tax.mjs` plus TypeScript declarations and `tests/indonesia-tax.test.mjs`. Helpers cover statutory monthly TER category mapping, configurable monthly TER lookup, and annual Pasal 17 reconciliation with full-thousand PKP rounding and negative final-period adjustment when prior withholding is excessive. Added `npm test` script. The helper is deliberately not yet wired into payroll because complete official TER bands, prior-period withholding persistence, employee tax classification, and refund handling need to be integrated together. Isolated tests pass 4/4 via Node's built-in test runner.

## Latest continuation — v6 tax integration
- Added `convex/indonesiaTax.ts` for Convex-safe TER category mapping, monthly TER band lookup, and annual Pasal 17 reconciliation.
- `taxConfigurations` now supports optional TER A/B/C band arrays. Automatic configuration saves require complete, ordered tables with an open-ended final row.
- `/settings/tax` now exposes a JSON editor for official TER bands and describes the automatic method accurately.
- At v6, `convex/payroll.ts` first integrated monthly TER and December annual reconciliation; v8 below extends final reconciliation to employee exit months.
- `payrollItems.taxCalculation` stores calculation method/category and annual reconciliation inputs/results.
- Automatic payroll refuses to calculate if TER tables are missing. Old configurations without TER bands must remain manual until the tables are populated.
- At v6, employee exit-month reconciliation and prior-employer withholding were not yet handled; exit-month reconciliation was added in v8. Daily-paid employees remain blocked from automatic tax mode until daily TER handling is implemented.
- Tests: `node --test tests/*.test.mjs` passes 4/4. TypeScript parser check passes 0 syntax diagnostics. Full `tsc`, lint, Next build, and Convex codegen remain blocked by absent dependencies; the typecheck attempt reports missing Convex/React/Node modules, not a clean typecheck.


## Latest continuation — v7 official monthly TER defaults
- Verified the full PP 58/2023 Appendix A-C monthly TER tables from the official Ministry of Finance JDIH PDF (44 bands for A, 40 for B, 41 for C).
- Added these complete tables as built-in defaults in `convex/indonesiaTax.ts`. The final band in each category is open-ended.
- Automatic tax configuration now uses the official defaults when the TER JSON editor is left empty; users may still provide a fully validated custom table.
- Updated `/settings/tax` copy to explain the default behavior and removed the client-side requirement to manually paste the tables.
- Added tests for complete table sizes, ascending boundaries/rates, and representative category boundary calculations. `node --experimental-strip-types --test tests/*.test.mjs` passes 5/5.
- Source: official PP 58/2023 Appendix A-C and category mapping. Daily TER is explicitly separate; payroll does not yet apply it because the current data model does not distinguish daily/non-monthly payment from monthly payroll for daily-wage employees.
- Still not a production tax sign-off: early termination final-period reconciliation, prior-employer tax history, daily/non-monthly payroll frequency, refund approval, and professional tax review remain open.

## Latest continuation — v8 employee final tax period
- `convex/indonesiaTax.ts` now exposes `isFinalTaxPeriod` and `calculateAnnualJobExpense` helpers.
- `convex/payroll.ts` now performs annual Pasal 17 reconciliation in December OR in the employee's recorded exit month.
- Inactive employees are included only in the payroll period containing their exit date, allowing final withholding/refund to be calculated without including them in later payroll periods.
- Prior locked payroll items in the same calendar year are aggregated; gross income is grouped by calendar month before applying the monthly job-expense cap.
- Attendance, incentives, overtime, and other deductions are bounded by the recorded exit date.
- Calculation version updated to `hardcore-payroll-2.1`.
- Tests now pass 7/7 using `node --experimental-strip-types --test tests/*.test.mjs`.
- Important remaining assumptions/gaps: employee tax-subject status is assumed to have existed from the start of the year; external previous-employer tax history is not supported; mid-period fixed-salary proration is not automatic; daily/non-monthly TER is still not implemented; negative final tax needs a formal refund approval workflow. Not a production tax sign-off.


## Latest continuation — v9 daily-paid PPh 21
- Employee schema supports `taxProfile`: `permanent_monthly` (default for existing records), `non_permanent_monthly`, or `non_permanent_daily`.
- Employee form and Excel import support the profile.
- Payroll: permanent monthly employees use annual Pasal 17 reconciliation in their final period; non-permanent monthly employees use monthly TER in every period; non-permanent daily employees use daily TER thresholds and 50% gross × progressive Pasal 17 above Rp2.5m/day.
- Daily tax is aggregated per attendance-present date; date-linked incentives/overtime are added to that day's gross, and monthly allowances are allocated across present days.
- Official rule references: PP 58/2023 Appendix D and PMK 168/2023 IV.1.1–IV.1.4 (PMK PDF pages 48–50).
- Tests added for Rp450k, Rp450,001, Rp2.5m, Rp3m, and progressive 50% base examples.
- Weekly/unit/borongan still need payment-event and average-daily gross data; they are not silently treated as daily.

- Refund workflow: negative final-period PPh21 items are marked pending; owner/finance can approve during review/approved/locked, then mark paid only after payroll is locked. State transitions are audit-logged; bank transfer is external.

- Prior employer history: `/master/tax-history` captures 1721-A1 annual gross, deductible amount, and PPh21 withheld. Multiple prior employers supported. Final-period reconciliation combines these figures with current-company locked payroll; PTKP is applied once. History changes are blocked while matching-year payroll is not draft.

- Holiday calendar: `/master/holidays` supports company-scoped CRUD and manual working-day override. Excel import sheet `Hari Libur` is available; attendance view displays month holidays and suggests `Libur` on selected holiday dates. Automated government calendar sync remains external/manual.

- Daily payroll safeguard: daily-wage workers are not double-penalized with monthly absence deductions after unpaid absences; tax trace stores payment-day count and total daily gross.

- Payroll period generation now uses company cutoff settings; a cutoff range crossing months (e.g. 26–25) selects the prior month's start and current month's end.

- Payroll cut-off date helper extracted to `src/lib/payroll-period.mjs` with cross-month and month-end clamp tests. Calculation version bumped to `hardcore-payroll-2.2`.
- Individual payslip detail route `/payslips/[id]` added with print-to-PDF browser workflow; generated slips now prefill recipient email from employee master. Secure server-side PDF storage and email delivery remain open.

- Transaction register now supports editing incentive, overtime, and deduction records; attendance already supported edit. Create/update/delete operations for attendance, incentives, overtime, deductions, and BPJS write audit events.

- Company logo upload is implemented through Convex Storage with image MIME and 5 MB validation; the current logo appears in company settings and individual payslip printouts.

- Final tax reconciliation now blocks when any earlier same-year employee payroll period is not locked (cancelled periods are ignored), preventing incomplete prior-income totals.

- Transaction registers now include a month filter for historical browsing; BPJS contribution records can be edited from the list.
