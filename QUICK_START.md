# MahiMaps quick start

The old standalone Express/SMTP quick start no longer applies to this site. For local testing without provider credentials:

    npm ci --prefix platform
    npm run dev:local

Open [Customer](http://localhost:3000) or [Admin](http://localhost:3003). Both use the same fictional local store. For real staging access use the [setup steps](README.md) and [environment guide](platform/docs/ENVIRONMENT.md). The previous quick start remains in the pre-retirement Git revision.
