# PWA Kit Storefront

This Salesforce B2C Commerce storefront maintains its own copy of the Retail React App in [`app/`](app/). You can follow a shopper's search from a Business Manager keyword rule to the React page, preview Page Designer content by ID, and configure the shopper login proxy on the server.

[View the storefront with the demo catalog](docs/screenshots/cover.png) · [Reproduce the preview](docs/screenshots/README.md)

## How keyword redirects work

1. The [B2C search hook](cartridges/int_pwakit_hooks/README.md) adds the merchant's redirect destination to the Shopper API response and preserves the product hits.
2. The [storefront hook](app/hooks/use-search-redirect.js) checks the destination against trusted origins and resolves Commerce URLs through Shopper SEO. Both [catalog search](app/pages/product-list/index.jsx) and the [product search demo](app/pages/product-search/index.jsx) keep the loading skeleton visible while the decision is pending.
3. The browser navigates to a supported destination. If a mapping fails, times out, or points to an untrusted origin, the page shows the original results without repeating the search.

## Where to make changes

- [Routes](app/routes.jsx) register the custom pages alongside the storefront's catalog, cart, and checkout pages.
- [Server-side rendering](app/ssr.js) handles the private login proxy, builds robots directives from the forwarded host, and redirects `/sitemap.xml` to `/sitemap_index.xml`.
- [Backend cartridges](cartridges/) provide search metadata and password reset email. Both ship as source in this repository.

An SDK update leaves the checked-in pages and components untouched. Use the [upstream upgrade guide](docs/upstream-upgrade.md) to bring in template changes and review local customizations.

## Getting started

Use Node 24 ([`.nvmrc`](.nvmrc)) and npm 11.19. For Node 22, the [minimum supported version](package.json) is 22.12.0.

```sh
nvm install
nvm use
npm ci
```

Choose a B2C Commerce instance you can access. Set `PWA_KIT_SLAS_CLIENT_SECRET` in the server environment for its private shopper login (SLAS) client. The example below selects [the sandbox](config/sbx.js). See [the environment example](.env.example) and [local setup guide](docs/local-development.md) for per-target credentials. Keep secrets out of Git.

```sh
DEPLOY_TARGET=sbx npm start
```

Open [localhost:3000](http://localhost:3000/) and try these paths with your site's catalog and locale. Each path links to its source.

| Path | What to look for |
| --- | --- |
| [`/product-search?q=shirt&limit=6`](app/pages/product-search/index.jsx) | A grid of up to six matching products, or a redirect if the merchant configured one for that term. |
| [`/page-viewer/:pageId`](app/pages/page-viewer/index.jsx) | Replace `:pageId` with a published Page Designer page ID to render its layouts and assets. |
| [`/test?arg=hello`](app/pages/test/index.jsx) | The diagnostic page displays `hello` as the query argument. |

## Configuration

[`config/default.js`](config/default.js) defines the default backend, proxies, and feature settings. [`config/sites.js`](config/sites.js) defines sites and locales. A bare `npm start` uses the target from your shell or `.env`, falling back to `default`. See [local development](docs/local-development.md) for file precedence and troubleshooting when switching instances.

## Development and testing

```sh
npm run lint
npm test
npm run build
```

The build refreshes [translations](translations/README.md) and checks the client bundle. Review changes to both `translations/` and `app/static/translations/compiled/`. See [local verification](docs/upstream-upgrade.md#local-verification) for upgrade tests and bundle budgets.

## Deployment

Deploy the storefront bundle to Managed Runtime and install cartridges on B2C Commerce separately. [Keyword redirects](cartridges/int_pwakit_hooks/README.md) require the search hook, trusted origins, and shopper permissions. [Password reset email](docs/upstream-upgrade.md#notify-configuration) requires the base cartridge, metadata, and a dedicated notification client.

Follow the [deployment guide](docs/deployment.md) to preview cartridge uploads, run preflight checks, publish a bundle, and check its status.

## Upstream and license

The source baseline is Salesforce's [Retail React App 11.0.0](https://github.com/SalesforceCommerceCloud/pwa-kit/tree/v3.22.0/packages/template-retail-react-app) with [PWA Kit 3.22.0](https://github.com/SalesforceCommerceCloud/pwa-kit/releases/tag/v3.22.0) and Commerce SDK React 6.0.0. Licensed under [BSD-3-Clause](LICENSE).
