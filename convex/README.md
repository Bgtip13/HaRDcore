# Convex backend

The schema is the initial domain model for one self-hosted company installation.

Before production:
1. Configure Convex Auth according to the current official Next.js integration guide.
2. Generate `_generated` by running `npx convex dev`.
3. Add server-side authorization helpers that resolve the signed-in user and active company membership.
4. Every tenant query/mutation MUST scope reads and writes by the resolved `companyId`. Never accept a trusted companyId from an untrusted browser argument.
5. Add indexes and validators as modules are implemented.
6. Add migration tests before changing payroll-related schema.
