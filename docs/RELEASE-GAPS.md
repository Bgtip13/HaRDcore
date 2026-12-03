# HaRDcore — Remaining work before commercial production

This checklist is intentionally explicit. The current source is a working foundation and should not yet be sold as a compliant, fully tested payroll system.

## Must complete before first paid customer

- [ ] Install dependencies and run official Convex code generation in a network-enabled environment.
- [ ] Resolve all TypeScript, ESLint, Next.js build, and Convex deployment diagnostics.
- [ ] End-to-end auth tests: owner signup, sign-in, invite acceptance, inactive member, role restrictions, session expiry, password reset/change.
- [ ] Add password-reset/change email workflow and transactional email provider configuration.
- [ ] Add automated tests for all CRUD/import functions, tenant isolation, locked-period immutability, payroll rounding, and race conditions.
- [ ] Complete PPh 21 edge cases: weekly/unit/borongan payment-frequency handling and employee tax-subject start/end dates. Prior-employer 1721-A1 values can now be entered manually and included in final reconciliation. Monthly TER A/B/C, employee exit-month final reconciliation, and daily non-monthly employee calculation are implemented; daily calculation treats each attendance-present date as a payment event and adds date-linked incentives/overtime; weekly/unit/borongan schedules are not yet modelled.
- [x] Add tax calculation trace per employee and persist previous withholding across periods. Negative final-period tax is presented as a refund with approval and paid-status tracking; payment itself remains an external bank transfer.
- [ ] Add configurable BPJS rules with applicable wage caps and employer/employee contribution distinction.
- [ ] Add automated holiday calendar sync from an authoritative government source. Manual holiday CRUD, Excel import, working-day override, and attendance date hints are implemented; imported calendars still require user verification.
- [ ] Complete audit coverage for every sensitive master/import mutation and add adjustment/reversal workflow for locked payroll. Transaction edit forms and create/update/delete audit events are implemented for attendance, incentives, overtime, deductions, and BPJS.
- [ ] Add secure server-generated PDF storage/download, email delivery, retry queue, mass-send preview, and delivery logs. Individual printable slip page with browser Save-as-PDF is implemented as a fallback. Current browser print is only a fallback for reports and individual slip output.
- [ ] Add user-facing account settings, password reset/change, and owner-only member management QA.
- [x] Add company logo upload (image-only, 5 MB limit), show current company branding on individual payslip printouts. Complete company profile/HR configuration fields and historical branding snapshots still need review.
- [ ] Add license server integration for subscription/lifetime entitlements, activation, renewal, revocation, and grace period.
- [ ] Add backup/restore, data export, retention policy, rate limiting, security review, and privacy/legal documents.
- [ ] Run UAT using synthetic payroll fixtures and have tax/BPJS rules reviewed by a qualified Indonesian payroll/tax professional.

## Current safeguards already in source

- Company membership is resolved from authenticated identity; browser-supplied company IDs are not accepted by business mutations.
- Roles are checked in server functions.
- Locked payroll items are snapshots; payroll cannot be recalculated after lock.
- Transaction entry and imports reject dates inside locked periods.
- Duplicate employee NIP, position codes, attendance date keys, and duplicate import master rows are skipped/rejected rather than overwritten.
- Import batches are capped at 200 rows and return row-level results.
- Employee records with historical references cannot be hard-deleted.

## Verification update — 2026-12-03

- [x] Manual PPh 21 item edits keep period-level deduction/net totals synchronized.
- [x] Sick deduction applies only to sick attendance without a note.
- [x] Tax configuration selection is period-aware (effective no later than period end) for calculation and manual-tax review gating.
- [ ] Full dependency-backed checks remain blocked because `npm install` timed out in the current runtime; do not treat syntax parsing as a typecheck or build.


## Tax-engine groundwork — 2026-12-03

- [x] Added pure helpers for TER category mapping (TK/0–TK/3, K/0–K/3), configured monthly TER band lookup, and annual Pasal 17 reconciliation.
- [x] Added built-in Node test suite for category mapping, TER boundary selection, PKP rounding, progressive annual tax, and over-withholding/refund outcomes.
- [x] Populate complete official monthly TER tables A/B/C from PP 58/2023 Appendix A-C as built-in defaults; empty TER JSON now selects these defaults in automatic mode. Custom overrides remain possible.
- [x] Integrate monthly TER into payroll outside the final annual reconciliation period and persist tax calculation trace.
- [x] Add separate daily/non-monthly worker workflow based on an explicit employee tax profile; weekly/unit/borongan schedules still need their own payment-event records.
- Verification at v7: `node --experimental-strip-types --test tests/*.test.mjs` passed 5/5, including the built-in official TER table structure and boundary checks. This tests isolated calculation helpers only; it is not a full application build or legal sign-off.

## Tax engine integration update (2026-12-03)
- Payroll now routes automatic monthly withholding through configured TER category A/B/C bands.
- December payroll performs annual Pasal 17 reconciliation using current-year locked payroll items, configured job-expense deductions, PTKP, and prior locked PPh 21 withholding.
- Payroll item snapshots store the tax method/category and annual reconciliation figures for traceability.
- Automatic mode is blocked unless all three TER tables are configured and structurally complete. The app does not silently substitute sample rates.
- The settings page accepts optional custom TER tables as JSON. Automatic mode uses built-in monthly TER A/B/C defaults from PP 58/2023 unless a complete custom table is supplied.
- At v7, final reconciliation for an employee who leaves before December was not yet implemented; this was addressed in v8 below. Daily-paid employees remain blocked from automatic mode because daily/non-permanent worker rules are not yet integrated. Imported external withholding is not yet supported.
- Tax rules, BPJS treatment, and payroll results still require professional tax review and end-to-end acceptance testing before production use.

## Employee final tax period — v8 continuation (2026-12-03)
- [x] Treat the month an employee exits as that employee's final PPh 21 period, not only December.
- [x] Include inactive employees in payroll only when their recorded exit date falls inside the payroll period; exited employees are not carried into later periods.
- [x] Reconcile current-year gross income and prior PPh 21 withheld from earlier locked payroll periods, then calculate the final period difference using Pasal 17.
- [x] Aggregate gross by calendar month before applying the monthly job-expense cap, avoiding repeated caps when a month has multiple locked payroll runs.
- [x] Stop attendance, incentive, overtime, and other deduction collection after the employee's recorded exit date.
- [x] Implement daily non-monthly worker withholding for daily-paid employees using the daily TER thresholds and 50% Pasal 17 base above Rp2.5m/day. Weekly/unit/borongan payment schedules still need explicit transaction/payment records.
- [x] Support manual prior-employer 1721-A1 records (gross, deductible, PPh21 withheld) and include them in the final reconciliation for joiners who worked elsewhere in the same tax year. Bulk import from CSV/Excel remains optional.
- [ ] Model cases where the employee's Indonesian subjective tax obligation itself starts or ends during the year; the current exit-date workflow assumes a resident taxpayer whose subjective obligation existed from the start of the calendar year.
- [ ] Add policy-based salary/allowance proration for employees exiting mid-period. Current fixed monthly base salary is not automatically prorated; HR/payroll must ensure the gross amount is correct before final reconciliation.
- [x] Add a dedicated refund review/approval and paid-status workflow when final-period tax is negative; evidence attachment is still not supported.
- [ ] Run full Convex/Next.js typecheck, codegen, build, integration tests, and tax-professional review before production use.


## Daily-paid employee PPh 21 — v9 continuation (2026-12-03)
- [x] Employee master now stores a tax profile: permanent monthly, non-permanent monthly, or non-permanent daily. Existing records default to permanent monthly.
- [x] Non-permanent monthly employees use monthly TER every period; they are not incorrectly forced into permanent-employee annual reconciliation.
- [x] Non-permanent daily employees use 0% up to Rp450,000/day, 0.5% above Rp450,000 through Rp2,500,000/day, and Pasal 17 on 50% of daily gross above Rp2,500,000/day.
- [x] Daily payroll tax groups attendance, incentives, and overtime by local payment date and allocates monthly allowances across present days.
- [x] Excel employee import template includes optional `Profil PPh21`.
- [ ] Weekly/unit/borongan earnings require payment-event records and average-daily gross calculation; do not classify them as daily until that workflow exists.
- [ ] Midyear tax-subject start/end handling remains open; prior-employer 1721-A1 can be entered manually.


## Refund approval workflow — v9 continuation
- [x] Negative final-period PPh 21 is explicitly marked `pending` rather than being silently treated as ordinary tax.
- [x] Owner/finance can approve the refund after payroll enters review; after payroll is locked, owner/finance can mark it paid.
- [x] Approval and paid-state transitions are audited. The app records status only; actual bank transfer is performed outside HaRDcore.


## Prior-employer tax history — v9 continuation
- [x] Added a company-scoped `priorEmployerTaxRecords` table with annual gross, deductible amount, and PPh 21 withheld by employer and tax year.
- [x] Added `/master/tax-history` UI for manual transcription from 1721-A1; multiple prior employers can be recorded.
- [x] Final-period reconciliation adds external gross/deductions/withholding and stores the values in the payroll tax trace. PTKP is applied once to combined income.
- [x] Records cannot be duplicated by employer/year or changed while a matching-year payroll is outside draft. All add/remove operations are audited.


## Workspace chrome — v9 continuation
- [x] Replaced hard-coded company/admin labels in authenticated module shell with the signed-in installation's company name and membership role.
- [x] Added the prior-employer tax history route to both the module shell and dashboard navigation.


## Holiday calendar — v9 continuation
- [x] Added holiday list/create/update/delete with company scoping and audit logs.
- [x] Added `Hari Libur` Excel template sheet and import kind; duplicates are skipped instead of overwritten.
- [x] Attendance view shows the selected month's holiday list and defaults a newly selected holiday date to the `Libur` attendance status unless the date is explicitly marked as a working-day override.
- [ ] Automated official government calendar sync is not included; upload/enter the current SKB calendar and verify the source.

- [x] Daily-paid employees are not charged the monthly attendance deduction on top of unpaid absence days; only days worked generate daily wages.

- [x] Payroll period date range now follows the company's configured cutoff start/end, including cross-month periods (for example, 26th–25th).

- [x] Final-period annual reconciliation now refuses to proceed if an earlier same-year payroll period for the employee is still draft/review/approved; cancelled periods are excluded. This prevents undercounting prior income/withholding.

## Security and audit hardening — continuation v10

- [x] Restrict member directory access to owner/HRD. Viewer and finance roles can no longer retrieve member account records through `users.listMembers`.
- [x] Add audit events for create/update/delete of employment-status rules. These master-data mutations previously lacked complete audit coverage.
- [ ] Continue reviewing all read queries for least-privilege access and add automated authorization tests against a live Convex test deployment.
- [ ] Full dependency installation remains unavailable in this runtime; `npm install --no-audit --no-fund` timed out again on 2026-12-03. Do not infer build/typecheck success from the Node test suite.

## Security hardening — v11 continuation (2026-12-03)
- [x] Fail closed when a user has multiple active company memberships in one deployment; this avoids nondeterministic first-membership tenant selection.
- [x] Reject access to a company that is inactive, consistently in shared `requireCompany` authorization and the current-company query.
- [x] Restrict member-directory user projection to name, email, and image instead of returning the full auth user document.
- [x] Validate invitation token length before hashing and normalize authenticated email consistently before comparison.
- [ ] These are source-level changes only until Convex codegen, typecheck, integration tests, and deployed authorization tests pass.
