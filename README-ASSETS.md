# Website assets

Customer images and videos are under platform/apps/customer/public/assets/. Keep public asset names stable unless the app, shared content, local fixtures and CMS references are checked together. The original 61 legacy public assets remain available at the same URL paths in the Customer app; only the redundant assets/ directory used exclusively by the old root build has been retired.

Shared Customer and Admin content definitions are under platform/packages/core/src/. The static legacy catalog and content import still read the copies in the Customer public directory. Do not commit private uploads, source downloads or generated test captures.
