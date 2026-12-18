# MahiMaps 2.0

The Next.js workspace in platform/ is the current website: Customer and Admin apps, shared code and ordered Supabase migrations. The old standalone Vite and Express implementation is retired in this source candidate; the complete preceding Git revision remains available for rollback. No provider account, data store, live deployment or DNS setting is changed by this source commit.

## Local preview

From the repository root:

    npm ci --prefix platform
    npm run dev:local

Open [Customer](http://localhost:3000) and [Admin](http://localhost:3003). This shared development preview uses fictional data and simulated sign-in/email, not live Supabase, SMTP or Twilio. Use npm run dev:platform and npm run dev:admin for separately configured Next apps. Run npm run build for Customer, or npm run build:platform for both. See [Asset locations](README-ASSETS.md) for website media.

## Staging, deployment and rollback

Use the [environment guide](platform/docs/ENVIRONMENT.md), [Supabase setup](SUPABASE_SETUP.md), [first owner and MFA setup](ADMIN_SETUP.md), [deployment guide](DEPLOYMENT.md), and [staging acceptance checklist](platform/docs/STAGING_ACCEPTANCE.md). Use separate staging configuration and never add populated environment files to Git. [Legacy content import](MIGRATION_PLAN.md) is a dry run by default; do not apply it blindly. Do not enable indexing or change production routing before staging acceptance and owner approval.

The former GitHub main revision is 94735cdfbb86f81aded4c85d89a9bb44d91bb3e7. Use it for source rollback, and record the existing Ready deployment separately for fast traffic rollback.

## Checks

From platform/ after installing the workspace, npm test runs unit/service tests, npm run test:db validates the local migrations, and npm run build builds both production applications. Browser specs use local fixtures; provider checks belong in staging.
