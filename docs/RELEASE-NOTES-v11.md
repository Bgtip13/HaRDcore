# HaRDcore v11 — Tenant Access Hardening

## Changes
- Shared tenant authorization now fails closed for zero, multiple, or inactive-company memberships.
- Current-company lookup applies the same one-active-membership and active-company rules.
- Member directory returns only the profile fields required by the UI (`name`, `email`, `image`).
- Invite acceptance validates token size before hashing and normalizes the verified identity email.

## Verification status
- `npm install --no-audit --no-fund --prefer-offline` timed out in this runtime; dependencies are not installed.
- No successful TypeScript typecheck, ESLint run, Next.js build, Convex codegen, deployment, or end-to-end test is claimed.
- Run the full release checklist in `RELEASE-GAPS.md` before production deployment.
