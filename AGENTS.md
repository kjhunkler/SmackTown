# SmackTown repository instructions

- Always push completed, verified changes to `origin/main`. If work takes place on a separate branch, fast-forward `main` to the verified commits and push it.
- Before every push to `origin/main`, increment `SMACKTOWN_VERSION` in `js/version.js` by one from the version currently on `origin/main`. Keep the `v<number>` format, for example `v256` becomes `v257`. Include the bump in the same push as the changes. The service worker uses this value as its cache key, so the bump forces the app to fetch current assets and retire the previous cache.
- Run the repository's `test-*.mjs` suites before pushing game changes.
