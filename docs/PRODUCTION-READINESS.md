# HaRDcore production readiness gate

A release is production-ready only after every gate below has evidence attached to the release record.

## Source and build
- [ ] Install dependencies from a committed lockfile (`npm ci`).
- [ ] Run `npx convex codegen` against the pinned Convex dependency; replace bootstrap bindings in `convex/_generated`.
- [ ] Pass `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`.
- [ ] Deploy schema/functions to a non-production Convex deployment and run smoke tests.

## Identity and tenant security
- [ ] Configure production Convex Auth URLs and strong secrets; never commit `.env.local` or deployment keys.
- [ ] Verify owner signup, sign-in/out, invite expiry/revocation, invite acceptance, inactive membership, and session expiry.
- [ ] Verify every query/mutation rejects cross-tenant IDs and unauthorized roles.
- [ ] Verify inactive company and ambiguous membership are denied (v11 source hardening).
- [ ] Configure rate limits, abuse monitoring, backups, and incident response.

## Payroll acceptance
- [ ] Validate salary components, cut-off, attendance, overtime, incentive, deductions, rounding, and locked-period immutability using synthetic and customer-approved fixtures.
- [ ] Obtain Indonesian tax professional sign-off for PPh 21 profiles, final-period reconciliation, prior-employer data, daily/weekly/unit/borongan cases, and refund handling.
- [ ] Obtain BPJS specialist sign-off and configure employer/employee portions, wage caps, effective dates, and applicable exemptions.
- [ ] Validate holiday calendar and working-day overrides for each operating region.
- [ ] Reconcile payslips and payroll totals against an independently prepared payroll run.

## Operations and legal
- [ ] Implement and test subscription/lifetime licensing, activation, renewal, grace, revocation, and offline behavior.
- [ ] Implement backup/restore and verify a full restore drill.
- [ ] Complete secure PDF storage, delivery queue, retries, and delivery logs if email distribution is enabled.
- [ ] Publish privacy notice, terms, data retention/deletion policy, and customer data-processing terms.
- [ ] Complete UAT, vulnerability review, monitoring, and rollback plan.

## Current evidence (2026-12-03)
- Unit tests: 10/10 pass using Node's built-in test runner.
- Convex TypeScript source syntax parse: passed.
- Dependency install: timed out in this environment.
- Full typecheck/lint/Next build/official Convex codegen/deployment/E2E: not run; not claimed as passed.
- PPh 21/BPJS legal review: not completed.

Do not use this checklist as a claim of compliance. It is a release gate and evidence log.
