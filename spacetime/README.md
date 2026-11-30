# SmackTown online services

The browser uses Authorization Code with PKCE and passes the SpacetimeAuth ID
token to SpacetimeDB. The module checks the issuer, client audience, and verified
email before creating an account. Account creation is idempotent and the module
stores the identity, account number, and creation time. Email stays with the
identity provider and the signed-in browser. Guests use a connection-scoped
identity. Fighter builds and saved hats are stored by the game in the browser.

## Maincloud and GitHub Pages

GitHub Pages builds the browser client and targets `smacktown-arena-online` by
default. To use another database or public browser client, set
`SMACKTOWN_SPACETIME_DB` or `SMACKTOWN_AUTH_CLIENT` in the repository variables.
Set the client variable to `off` for a guest-only deployment.

An auth client needs email magic links enabled and the exact site root
registered as a redirect URI. The production redirect is
`https://smacktownarena.com/`. Set `SMACKTOWN_AUTH_CLIENT` to the same public
client ID in the environment when publishing the database. Only the public
client ID goes into the browser build.

Use SpacetimeDB CLI 2.15.0 and a supported Node.js 24 release. From the repo
root, publish with the CLI profile that owns the database and regenerate the
bindings after module changes.

```powershell
npm --prefix spacetime/module ci
spacetime publish --server maincloud --delete-data=never --module-path spacetime/module smacktown-arena-online
spacetime generate --lang typescript --out-dir spacetime/bindings --module-path spacetime/module
npm --prefix spacetime ci
npm --prefix spacetime run build
```

## Local integration test

Start an isolated database in a separate terminal.

```powershell
spacetime start --listen-addr 127.0.0.1:3027 --in-memory --non-interactive
```

From the repo root, install the dependencies as above, then build and run the
integration test against that database.

```powershell
spacetime publish --server http://127.0.0.1:3027 --anonymous --yes --delete-data=never --module-path spacetime/module smacktown-presence-test
npm --prefix spacetime run build
node --test spacetime/test-presence.mjs
```

To try the browser against the same local database, set `server` and `database`
in `js/online-config.js` to the local values and serve the repo root. A plain
static checkout uses peer-to-peer presence when `database` is blank.
