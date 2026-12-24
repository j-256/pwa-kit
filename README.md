:loudspeaker: Hey there, Salesforce Commerce Cloud community!

We're excited to hear your thoughts on your developer experience with PWA Kit and the Composable Storefront generally! Your feedback is incredibly valuable in helping us guide our roadmap and improve our offering.

:clipboard: Take our quick survey here: [Survey](https://forms.gle/bUZNxQ3QKUcrjhV18) 

Feel free to share this survey link with your colleagues, partners, or anyone who has experience with PWA Kit. Your input will help us shape the future of our development tools.

Thank you for being a part of our community and for your continuous support! :raised_hands:

# The Retail React App

A project template that includes an isomorphic JavaScript storefront and [Progressive Web App](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps) built using [React](https://reactjs.org/) and [Express](https://expressjs.com/). It uses a modern headless architecture that enables developers to decouple front-end code from back-end systems. It leverages popular open-source libraries in the React ecosystem, such as [Chakra UI](https://chakra-ui.com/) components, [Emotion](https://emotion.sh/docs/introduction) (CSS-in-JS), [Webpack](https://webpack.js.org/), and many more.

Developers don't have to worry about the underlying infrastructure, whether they're developing their app locally, deploying it to a [Managed Runtime](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/mrt-overview.html) environment, or testing the app live.

## Requirements

- Node 22.12 or later on major 22, or Node 24
- npm 11.19

## Upstream source

The copied storefront source tracks [Retail React App 11.0.0 and PWA Kit 3.22.0](https://github.com/SalesforceCommerceCloud/pwa-kit/releases/tag/v3.22.0), with Commerce SDK React 6.0.0. Local pages, backend mappings, and private SLAS authentication are retained. See [upstream upgrades and backend rollout](docs/upstream-upgrade.md) for source ownership and verification.

Password reset uses the bundled [`app_pwakit_base` cartridge](cartridges/app_pwakit_base/README.md) for transactional email. Each backend needs the cartridge, its metadata, a dedicated notify SLAS client, and server-side notify credentials before reset emails can be delivered. Updating the storefront source alone does not install these prerequisites.

The custom routes include `/page-viewer/:pageId`, `/test`, and `/product-search`. The sitemap alias `/sitemap.xml` redirects to `/sitemap_index.xml`.

## Get Started

Install the supported Node release, install the locked dependency tree, and start the development server:

```sh
nvm install
nvm use
npm ci
npm start
```

The checked-in `.nvmrc` selects the latest installed Node 24 release. npm rejects install, CI, and script commands when the active Node version is outside the supported range in `package.json`; the package metadata separately pins the expected npm release.

GitHub Actions runs the full tests and production build on Node 24 for pull requests and pushes to `main`, excluding Markdown-only changes. To check the supported Node 22 minimum too, manually dispatch `CI` with `compatibility` enabled. Run that compatibility check before a release or a change to the supported runtime range. Both paths install the locked dependencies with `npm ci`.

Now that the development server is running, you can open a browser and preview your commerce app:

-   Go to http://localhost:3000/

## Local development environment

`npm start` loads local environment variables from git-ignored `.env` files before starting the dev server. Copy `.env.example` and fill in what you need.

- `.env` is always loaded; put `DEPLOY_TARGET` here to choose the default target for a bare `npm start` (e.g. `sbx`; an unset target resolves to `config/default.js`).
- `.env.<DEPLOY_TARGET>` is overlaid on top for target-specific values, so each backend can supply its own private SLAS client secret.

`${VAR}` references expand from your shell environment, so a secret like the SLAS client secret is referenced by name and never has to live in a file:

```sh
# .env
DEPLOY_TARGET=sbx

# .env.<target> (the var name embeds that target's backing instance)
PWA_KIT_SLAS_CLIENT_SECRET=${SLAS_PRIVATE_CLIENT_SECRET_<instance>}
```

Precedence per key: the files fill only what your environment has not already set, so a shell export or an inline `VAR=x npm start` wins over the files; among the files, `.env.<target>` overrides `.env`. `PWA_KIT_SLAS_CLIENT_SECRET`, `PWA_KIT_NOTIFY_SLAS_CLIENT_ID`, and `PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET` always take a nonempty file value over an ambient shell value so credentials from another backend cannot shadow the selected target. Switch targets per run with `DEPLOY_TARGET=default npm start`; see [Switching backend instances](#switching-backend-instances) for the token-cache caveat.

### Switching backend instances

The shopper login SDK caches its SLAS access and refresh tokens in the browser keyed by the storefront's site ID, not by the backend instance. If you repoint the dev server at a different B2C Commerce instance while reusing the same browser profile, and both configs share a site ID, the SDK keeps sending the previous instance's cached token. That token is valid but belongs to the wrong instance, so Shopper API calls proxied through `/mobify/proxy/api` return `403 Forbidden` while the page itself still loads.

To recover, clear site data for `http://localhost:3000` (DevTools > Application > Clear site data) and reload, which mints a fresh token for the current instance; using a separate browser profile per instance avoids the collision entirely. A `403` here means a valid token aimed at the wrong instance, which is distinct from a `401`, which means a genuine authentication failure worth investigating on its own.

## B2C cartridge upload

`npm run deploy:cartridge` uploads `app_pwakit_base` by default, or `int_pwakit_hooks` when selected with `--cartridge int_pwakit_hooks` using the installed [B2C CLI](https://salesforcecommercecloud.github.io/b2c-developer-tooling/cli/code.html). It uses `cartridges/app_pwakit_base` when present; otherwise, it resolves the cartridge inside the installed `ccExtensibility.extends` template. Run `npm ci` first for an extensibility project. A storefront build is not required.

Use `--cartridge all` to upload both `app_pwakit_base` and `int_pwakit_hooks` to the same explicit code version. The wrapper resolves both sources and runs the configured preflight once before starting either upload. It then uploads sequentially from each resolved source, supporting an installed template base cartridge alongside local hooks. `--activate` or `--reload` is applied only to the final upload; the CLI performs it after that upload succeeds. A failure stops the remaining work and preserves the failing status. Uploads are not atomic: earlier successful uploads remain, and a failed step may have partially changed remote files. Inspect the remote code version before retrying.

For `--cartridge all --dry-run`, JSON stdout contains `cartridges`, `sources`, `authentication`, `commands`, and `cwd`. The commands are ordered, with activation/reload only on the final command. Single-cartridge previews retain their existing `source` and `command` fields.

Install the CLI with `npm install --global @salesforce/b2c-cli`. Configure named connections such as `sandbox` and `staging` using the CLI's project or shared `dw.json` configuration, with the appropriate hostname for each instance. Project connection files and P12/PFX files are ignored by Git. Keep certificate files and credentials in protected storage.

For `--instance <name>` or an exported `SFCC_INSTANCE`, the wrapper maps a complete exported `WEBDAV_USER_<name>` / `WEBDAV_PASS_<name>` pair to the CLI's `SFCC_USERNAME` / `SFCC_PASSWORD`. This supports `WEBDAV_USER_sandbox` / `WEBDAV_PASS_sandbox` and `WEBDAV_USER_staging` / `WEBDAV_PASS_staging` without copying credential values into files. The selected pair overrides generic WebDAV credentials; a partially configured or empty pair fails before upload. If neither variable is present, the CLI uses its native authentication configuration. The connection file still supplies the hostname and optional certificate settings. Dry-run output identifies the selected credential-variable names without printing their values.

`b2c setup inspect` reports native CLI configuration, not the wrapper's effective credential mapping. `--instance` selects a connection declared in a `dw.json` catalog; it does not derive a hostname from the name. Missing hostname and Basic credentials mean those settings have not been resolved, even when unrelated OAuth or MRT credentials appear. Native inspection does not map `WEBDAV_USER_<name>` / `WEBDAV_PASS_<name>`: supply the equivalent `SFCC_USERNAME` / `SFCC_PASSWORD` variables when inspecting that authentication. To inspect overrides that the upload receives through `--server`, set the equivalent `SFCC_SERVER` variable for the inspection command.

Ignored local connection and environment files are not copied into Git worktrees. Use the same protected connection file explicitly with `--config /absolute/path/dw.json` for inspection and upload, or configure a shared native CLI default. The wrapper does not create missing connections. Confirm the resolved hostname and authentication before uploading.

With a configured connection, inspect its hostname and certificate settings, preview the upload, and then upload to an explicit code version:

```sh
b2c setup inspect --instance sandbox
npm run deploy:cartridge -- --instance sandbox --code-version version1 --dry-run
npm run deploy:cartridge -- --instance sandbox --code-version version1
npm run deploy:cartridge -- --instance staging --code-version version1
npm run deploy:cartridge -- --cartridge all --instance staging --code-version version1 --dry-run
npm run deploy:cartridge -- --cartridge all --instance staging --code-version version1
```

Replace `version1` with the reviewed target code version. `--code-version` or an exported `SFCC_CODE_VERSION` is required; the wrapper does not discover the active version. A dry run runs any configured preflight, then prints the source and command without invoking the CLI or checking the remote connection. `--config` selects a different connection file, and `--server` overrides the instance hostname. The mapped WebDAV pair takes precedence over `SFCC_USERNAME` and `SFCC_PASSWORD`. Other shell `SFCC_*` variables and the CLI's project `.env` can override connection-file values; inspect the effective configuration when switching instances. The wrapper does not expand `${VAR}` references in B2C connection files or load the storefront's `.env.<target>` overlays. The wrapper resolves paths and runs the CLI from the project root.

For certificate-based MFA, configure `certificate` and `certificate-passphrase` on the selected connection, or supply `SFCC_CERTIFICATE` and `SFCC_CERTIFICATE_PASSPHRASE` through the environment. `--certificate /absolute/path/client.p12` overrides the certificate path. The CLI accepts PKCS12 `.p12` and `.pfx` files; prefer absolute paths and keep passphrases out of command arguments. A separate certificate endpoint can use `webdav-hostname` in `dw.json` or `--webdav-server` on the wrapper. Certificates are optional, and using one does not disable server certificate verification. See [B2C CLI mTLS configuration](https://salesforcecommercecloud.github.io/b2c-developer-tooling/guide/configuration.html#two-factor-authentication-mtls).

Upload does not import preference metadata, modify a site's cartridge path, configure a notify client, or enable email features. Add `--activate` or `--reload` only when intending that operation; these require API credentials and permissions, and reload needs another code version to toggle through. Follow the cartridge's installation instructions for the remaining backend setup. Email delivery assumes the shopper login is the recipient email, matching the upstream cartridge.

Run `npm run deploy:cartridge -- --help` for options and exit statuses. Verify the wrapper with `npm test -- -- --watch=false --coverage=false --runTestsByPath scripts/deploy-cartridge.test.js`.

Set `PWA_KIT_PREFLIGHT` to one absolute executable path to enable a read-only local deployment check. The checker runs once from the project root with `all --project-root <path>` to check the storefront and both cartridges. The `push` and `push-map` scripts run it before building. Cartridge uploads and dry runs append one `--cartridge <name> --source <path>` pair per selected cartridge so the checker can validate each resolved upload path before any upload. The selection only limits what gets uploaded.

An unset variable skips the check. An empty or relative path fails with status 2 and an unavailable executable fails with status 3. A nonzero exit blocks publication and preserves the status. Termination by signal returns 1. Diagnostics and checker output go to stderr to preserve dry-run JSON. Help, standalone builds, and direct CLI calls skip the check.

## Checking deployment status

After pushing a bundle to Managed Runtime, check a target's current deployment state with `npm run deploy-status -- <target>` (e.g. `npm run deploy-status -- sbx`). It prints the Managed Runtime state (`ACTIVE` once live) and reads the same `~/.mobify` credentials as `npm run save-credentials` / `npm run push`.

## Localization

See the [Localization README.md](./translations/README.md) for important setup instructions for localization.

## Configuration Files

The Retail React App's configuration files are located in the `app/config` folder. For more details, see [Configuration Files](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/configuration-options.html) in the documentation.

## Documentation

The full documentation for PWA Kit and Managed Runtime is hosted on the [Salesforce Developers](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/overview) portal.

### Useful Links:

-   [Get Started](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/getting-started.html)
-   [Skills for Success](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/skills-for-success.html)
-   [Set Up API Access](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/setting-up-api-access.html)
-   [Configuration Options](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/configuration-options.html)
-   [Proxy Requests](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/proxying-requests.html)
-   [Push and Deploy Bundles](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/pushing-and-deploying-bundles.html)
-   [The Retail React App](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/retail-react-app.html)
-   [Rendering](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/rendering.html)
-   [Routing](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/routing.html)
-   [Phased Headless Rollouts](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/phased-headless-rollouts.html)
-   [Launch Your Storefront](https://developer.salesforce.com/docs/commerce/pwa-kit-managed-runtime/guide/launching-your-storefront.html)

## Search keyword redirects

The standard `/search` page and `/product-search` demo support Business Manager search-driven redirects through the project-owned `int_pwakit_hooks` cartridge. The hook preserves normal SCAPI search results while adding redirect metadata. The storefront shows the same loading skeleton while it waits for a new keyword's results and resolves any redirect through Shopper SEO. Ordinary searches display results immediately after search completes. If mapping fails, the destination is unsafe, or the lookup times out, the storefront displays the original results without repeating the search.

See the [hook and storefront guide](cartridges/int_pwakit_hooks/README.md) for the response contract, trusted-origin configuration, shopper scope, cartridge registration, merchant rules, diagnostics, and staging-to-production rollout. Upload the hooks cartridge explicitly with `npm run deploy:cartridge -- --cartridge int_pwakit_hooks --instance sandbox --code-version reviewed-version`; use `--dry-run` to inspect the selection first. Upload alone does not register hooks, activate code, configure rules, or deploy the storefront.
