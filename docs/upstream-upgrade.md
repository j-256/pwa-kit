# Upstream upgrades and backend rollout

## Source ownership

This application embeds the standalone [`@salesforce/retail-react-app`](https://github.com/SalesforceCommerceCloud/pwa-kit/tree/v3.22.0/packages/template-retail-react-app) template. Its source baseline is Retail React App 11.0.0, paired with PWA Kit dev, runtime, and React SDK 3.22.0 and Commerce SDK React 6.0.0. The [release notes](https://github.com/SalesforceCommerceCloud/pwa-kit/releases/tag/v3.22.0) describe the upstream changes and SLAS identifier requirements.

An SDK dependency upgrade does not update copied storefront source. For a source refresh, obtain the published template packages for the recorded baseline and target, verify their npm integrity metadata, and compare the files. Apply the upstream delta with the previous template as the comparison ancestor; resolve local overlaps by behavior. Update this baseline alongside the source and SDK pins. Keep generated package metadata such as npm's `gitHead` out of this application's manifest.

The local customizations include `/test`, `/product-search`, and `/page-viewer/:pageId`; product-search hydration behavior; forwarded-host origins and robots/sitemap output; private SLAS proxy configuration; the `default` and `sbx` backend mappings; site/locale and image-host settings; Active Data through the `b2c` proxy; local dotenv startup; deployment-status and bundle tooling; and dependency/security policy. Preserve these when resolving template overlaps. Runtime settings must not inherit upstream demo tenant, client, Data Cloud, or analytics identities.

The cartridge source is included in the upstream monorepo at `packages/template-retail-react-app/cartridges/app_pwakit_base` and in the published Retail React App package. This repository keeps it under `cartridges/app_pwakit_base`. The focused metadata archive at `metadata/pwakit-notify` combines its organization and site preference definitions into the platform's `meta/system-objecttype-extensions.xml` layout. Keep that archive aligned with the cartridge's source XML when updating upstream.

## Authentication and optional features

`app.useSLASPrivateClient` selects the private-client behavior for both SSR and the browser provider. The same-origin proxy endpoints include the MRT environment base path. Keep private credentials server-side and preserve the target's existing shopper client.

Google social login remains enabled. Passwordless login, guest order lookup, one-click checkout, multiship, Salesforce Payments, Commerce Agent, embedded-agent messaging, and MRT Data Store are disabled by default. Data Cloud has no configured tenant or application identity. HttpOnly session-cookie migration and tracing require explicit configuration. Upstream feature source is available without enabling a new backend integration.

Password reset uses `mode: 'callback'`, `/reset-password-callback`, and `/reset-password-landing`. The old Marketing Cloud callback sender and its environment-variable readers are removed. Registration-verification callbacks stay unconfigured while one-click checkout is disabled.

Callback email and token fields must match nonempty signed SLAS claims. Existing-shopper notifications also forward the signed `login_id` as `data.loginId`, separately from the recipient's `email_id`, so accounts whose login differs from their contact email can receive links. This application and its cartridge share that request contract and must be deployed together. See the [SLAS reset flow](https://developer.salesforce.com/docs/commerce/commerce-api/guide/slas-password-reset.html) for the distinction between login and contact email.

## Notify configuration

Transactional email uses a dedicated private SLAS client whose only configured scope is `c_pwakit_notify`. It is separate from the shopper client. Never add that scope to the shopper client or reuse the shopper client secret for notification delivery.

| Setting | Purpose |
| --- | --- |
| `PWA_KIT_NOTIFY_SLAS_CLIENT_ID` | Non-secret client ID, exposed as `app.commerceAPI.parameters.notifyClientId` |
| `PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET` | Server-side secret for the dedicated notify client |
| `pwakitNotifyEnabled` | Organization preference; explicit `false` disables cartridge delivery |
| `pwakitStorefrontHost` | Site preference containing the shopper-facing hostname used in email links |

The notify client ID defaults to empty. A missing client ID or secret causes an actionable callback failure; there is no shopper-client fallback. Supply the values separately for each backend. Local `.env.<target>` files can reference environment variables, as shown in [`.env.example`](../.env.example). Nonempty target-file values for the shopper secret and both notify settings override stale ambient values. Keep automation secrets in protected, purpose-specific storage and supply deployment secrets through the environment; do not commit secret values.

## Backend rollout

The `default` production backend and the `sbx` sandbox need independent setup. Source integration does not deploy cartridges, import metadata, provision SLAS clients, or change hosted environment variables. Review the target, code version, site cartridge path, callback URIs, and credentials before making those changes.

1. Configure and inspect the intended B2C CLI target with `b2c setup inspect`; keep credential output masked. Use the CLI's normal configuration resolution rather than putting secrets on the command line.
2. Validate `metadata/pwakit-notify` with `b2c validate metadata/pwakit-notify`, then import the focused archive with `b2c job import metadata/pwakit-notify --show-log`. Inspect the completed import and read back the affected preference definitions.
3. From the repository root, upload `cartridges/app_pwakit_base` with `b2c code deploy cartridges -c app_pwakit_base --code-version <reviewed-code-version>`. Add `app_pwakit_base` to the intended site's existing cartridge path while preserving its other entries.
4. Activate the reviewed version to register its Custom API and hook. If uploading into the already active version, use the CLI's reload workflow; reload requires another code version to toggle through and credentials with activation permission. Verify Custom API registration after activation.
5. Set the site's `pwakitStorefrontHost` preference to its public storefront hostname, without a scheme or trailing slash. Configure a suitable `customerServiceEmail` sender and working B2C mail delivery. Confirm `pwakitNotifyEnabled` is not explicitly disabled.
6. Provision the separate private SLAS notify client with `c_pwakit_notify`, configure its ID and secret for the matching storefront backend, and register the configured reset callback URI on the shopper client. Register passwordless and registration callback URIs only when enabling those features.
7. Verify a registered test shopper's reset request, cartridge email delivery, link destination, reset completion, normal login, and callback failure diagnostics on the selected backend. A sandbox result does not establish production readiness.

Until these backend prerequisites are installed, password-reset callbacks cannot deliver mail. Do not deploy the updated storefront ahead of its backend setup. See the [cartridge guide](../cartridges/app_pwakit_base/README.md) for endpoint behavior, templates, and diagnostics.

## Local verification

Use `npm ci` with the supported Node and npm versions. Run focused auth, routing, custom-page, and dotenv regressions during integration. A broad template migration changes shared providers, SSR, auth, and checkout, so run the full application tests and production build before review.

Run `npm run build-translations` after merging source and catalog updates. Include both source catalogs under `translations/` and compiled catalogs under `app/static/translations/compiled/`. Repeat generation and compare both directories to ensure it is deterministic. The production build runs translation generation and the client-bundle guard.

Verify desktop and mobile storefront behavior, private-client proxy routing, hydration, preserved custom routes, and the absence of traffic to unconfigured optional integrations. Automated mock tests verify application behavior but cannot establish that a backend cartridge is registered or that an email reached its recipient.

## Bundle budgets

The gzip limits in `package.json` are 111 kB for `build/main.js` and 450 kB for `build/vendor.js`. The main budget follows the Retail React App 11 template. The vendor budget accommodates the maintained local dependency set, including newer React Intl and Framer Motion versions than the upstream template pins. Retain these as regression limits when changing source or dependencies; investigate growth before increasing them.

After building, `INTERNAL_SKIP_CACHE=1 node node_modules/bundlesize2/index.js` checks the existing artifacts without contacting the tool's external cache service. `npm run test:max-file-size` performs a build followed by the size check.
