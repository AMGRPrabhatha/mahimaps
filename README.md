# MahiMaps 2.0

The Next.js workspace in platform/ contains the customer website, invitation-only Admin app, shared code, and 27 ordered Supabase migrations. The original root Vite build and Express mail server remain available for the legacy website.

## Local preview

Run from the repository root:

    npm ci --prefix platform
    npm run dev:local

Open [Customer](http://localhost:3000) and [Admin](http://localhost:3003). This shared development preview uses simulated sign-in and email with fictional data. It does not use live Supabase, SMTP, or Twilio. Use npm run dev:platform and npm run dev:admin for separately configured Next apps. Run npm run build:platform to build both; the root npm run build still builds the original site.

## Staging and deployment

Follow the [environment guide](platform/docs/ENVIRONMENT.md), [Supabase setup](SUPABASE_SETUP.md), [first owner and MFA setup](ADMIN_SETUP.md), [deployment guide](DEPLOYMENT.md), and [staging acceptance checklist](platform/docs/STAGING_ACCEPTANCE.md). Use separate staging configuration and never add populated environment files to Git. The [legacy content import](MIGRATION_PLAN.md) is review-only by default and must not be applied blindly. This release branch is configured not to trigger automatic Vercel deployments. Its push is not approval to deploy, merge, enable indexing, or change DNS.

## Checks

After installing workspace dependencies, cd platform. Use npm test for unit/service tests, npm run test:db for isolated database tests, and npm run build for both production builds. Browser specs use local fixtures. Generated QA captures and local testing state are excluded from this release.
