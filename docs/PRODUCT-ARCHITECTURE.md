# HaRDcore Product Architecture

## Deployment boundary
Each customer receives an isolated installation:
- Dedicated Next.js/Vercel project
- Dedicated Convex deployment
- Dedicated environment secrets
- Dedicated license entitlement

This is intentionally not a shared multi-tenant SaaS database. `companyId` is still present in the schema as defense-in-depth and to support future expansion, but initial provisioning creates one company per deployment.

## Roles
- `owner`: installation owner, user administration, company settings, all business data
- `hrd`: employee and attendance administration, payroll preparation, payslip distribution
- `finance`: payroll review, tax and payment reports, exports
- `viewer`: read-only dashboards and permitted reports

Authorization is enforced in Convex functions, never only by hiding UI elements.

## Payroll lifecycle
`draft -> review -> approved -> locked`
`draft/review -> cancelled`

Locked records are immutable. Corrections use adjustment entries or a controlled reversal, preserving the original payroll record and audit trail.

## Calculation boundaries
- Payroll calculation runs in authenticated Convex mutations; the reusable pure tax helper is in `src/lib/payroll.ts`.
- Inputs are normalized snapshots.
- Outputs contain itemized earnings, deductions, employee snapshots, calculation version, and a tax calculation trace (including prior-employer figures or daily-payment summary where applicable).
- Currency is integer IDR.
- Tax configuration is effective-dated and versioned.
- Monthly TER A/B/C, daily non-monthly withholding, and permanent-employee final-period reconciliation are implemented in the current source. Weekly/unit/borongan records, taxpayer-subject start/end cases, and professional legal validation remain release gates.

## Licensing
The app should verify a signed entitlement from a license service. The customer installation stores only the masked key and signed entitlement. A short grace period supports temporary network outages. Historical payroll data remains readable even if a license expires; new payroll processing can be restricted according to license terms.
