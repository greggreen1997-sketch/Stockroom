# Stockroom · v0.5.0 local reminders

GMG Solutions | Personal inventory PWA | **Development source, not v1.0**

This milestone uses React, TypeScript, Vite, IndexedDB, Lucide and locally bundled Manrope (installed as a dependency). It follows the approved GMG v1.0 neutral palette and the final Home / Stock / Meals / Shopping navigation with a Home settings cog. The dark blue package icon is a **proposal**, inspired by Budget Buddy's existing dark wallet artwork, not an approved company logo.

## Included

- Eight editable default categories, with a deliberately empty inventory.
- Draft dashboard with computed stock health, paged category tiles and dashboard section selection/order.
- Product creation, editing, search, status filters, sorting, exact/fractional quantity and plus/minus adjustments; optional text details.
- Versioned IndexedDB data model and validated JSON export/restore. Local stock adjustment history and inverse-delta undo.
- PWA manifest and generated content-hashed offline service worker. The update flow is modelled on Budget Buddy 2.0.1: waiting worker, in-app alert, settings indicator, release notes, pre-update backup recommendation, explicit activation and reload.
- GitHub Actions Pages build/deployment workflow and automated domain tests.

Inventory, meals, intelligent ingredient matching, shopping and local notification preferences are implemented. Local reminders use the device calendar and refresh on opening, focus and while running. Optional icon badges require browser support and permission; scheduled background push requires a future server. Import from Notion, batch expiry handling, photo capture, scanner and remaining refinements will come later. This is a single-device, single-active-window development build, not a shared service. Do not put important live inventory data into it until the browser tests and recovery checks are complete. No Notion data is included.

## Local development on Mac

Requires Node.js 22 and npm. Open Terminal in the extracted `stockroom-v0.1` directory:

```sh
npm install
npm test
npm run dev
```

Open the localhost address Vite prints. The service worker is intentionally disabled in development. For a production preview:

```sh
npm run build
npm run preview
```

Production offline installation requires a secure context (localhost on the Mac or HTTPS on iPhone). Plain HTTP over a LAN is not suitable for testing installation and offline behaviour.

## GitHub Pages setup

1. Create a new **stockroom** repository, separate from Budget Buddy. For no-cost Pages on GitHub Free, use a public repository (source and icon assets public; no inventory data). Do not upload backup files or personal data. If public source is undesirable, choose another hosting approach.
2. Upload the *contents* of this directory, including the hidden `.github` workflow directory and `.gitignore`. On a Mac, Git is the reliable way to include hidden files. The first commit should be on `main`.
3. In repository Settings → Pages, select GitHub Actions as the source. Run the `Deploy Stockroom` workflow, or push to `main`. Check that tests and build succeed and use the URL reported by the deployment job.
4. Open the deployed HTTPS URL on iPhone Safari, then Share → Add to Home Screen. Keep the same origin/path for later releases. The installed app stores data in its own browser origin, not in GitHub; moving to another host/device requires export and restore.
5. Use Settings → Back up to Files, and verify the file exists. Test restore using disposable data before migrating real inventory.

## Update release procedure

Change `VERSION` in `src/core.ts`, the package version, and `public/release-notes.json` together for each release. Build the project; the service worker generation script computes a content hash for a version-specific cache and embeds release notes. Deploy the whole build as one release. The installed app checks for a waiting worker on launch/return to foreground or manually from Settings. It does not automatically activate a new worker while the app is open. Back up to Files before accepting updates. A waiting worker can still activate when no controlled app clients remain, so version migrations must always be safe. Never change the app's deployed URL casually.

## Verification and limitations

In the authoring environment, TypeScript domain/storage checks, syntax transpilation, and all 13 automated domain tests passed. Network access to npm was unavailable, so package installation, the complete dependency-aware frontend typecheck, Vite build, Pages deployment and real Safari/iPhone tests have NOT been performed. No dependency lockfile was generated; generate and commit `package-lock.json` during the first successful install, then change CI to `npm ci`. The current project is a source handover and not a verified deployable release. Test home viewport fit, reduced motion, keyboard/modal accessibility, persistence and an actual two-version offline update before release. App icon approval remains outstanding. IndexedDB can be removed by browser storage eviction or clearing site data; export backups separately. Only the data model, not the actual shared-server security or sync layer, is present.

Approved planning reference: Stockroom Master Development Specification v1.1, 6 December 2026. Official design reference: GMG Solutions Brand & Design Standards v1.0, 5 December 2026. Both remain separate from the public source archive.
