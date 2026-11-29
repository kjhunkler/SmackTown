`combat-v253.tar.gz` contains the original simulation, build stats, renderer, and affected tests from v253 (c4a1208). It is a source backup for the combat overhaul.

To restore on the v254 tree, run `tar -xzf backups/combat-v253.tar.gz` from the repository root. Increment the version in `js/version.js` to give the restored build a fresh offline cache, then run the root `test-*.mjs` suites. On a later version, revert the overhaul commit with Git so you can reconcile intervening changes to these files.
