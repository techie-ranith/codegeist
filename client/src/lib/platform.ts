/**
 * Build target. The same source produces two bundles:
 *   `npm run build`       → web/Vercel  (marketing landing page at "/")
 *   `npm run build:forge` → Forge Custom UI (lands straight on the app)
 *
 * `import.meta.env.MODE` is a compile-time constant, so the unused branch is
 * dead-code-eliminated and the landing page never ships in the Forge bundle.
 */
export const IS_FORGE = import.meta.env.MODE === 'forge'

/** Where an unknown or root route should land on this target. */
export const HOME_ROUTE = IS_FORGE ? '/home' : '/'
