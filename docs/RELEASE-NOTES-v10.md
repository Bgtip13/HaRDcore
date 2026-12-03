# HaRDcore v10 — Security and Audit Hardening

## Changes

- `users.listMembers` now allows only `owner` and `hrd` roles. The endpoint previously exposed the company member directory to any active role, including `viewer` and `finance`.
- Employment-status master create, update, and delete operations now write audit events with actor, entity, action, and summary.

## Verification

- `npm test`: 10/10 passed.
- Node TypeScript syntax checks: `convex/users.ts` and `convex/masters.ts` passed.
- `npm install --no-audit --no-fund`: timed out; no dependency-backed TypeScript check, ESLint, Next.js build, Convex codegen, or deployment was possible.

## Not production sign-off

This release is incremental hardening, not a production-readiness declaration. Remaining work includes authorization integration tests, full dependency-backed checks, password recovery/email, payroll edge cases, BPJS legal configuration, secure PDF delivery, licensing, backup/restore, security review, and professional Indonesian payroll/tax review.
