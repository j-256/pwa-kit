# app_pwakit_base

This cartridge comes from the PWA Kit monorepo's Retail React App 11.0.0 template. It sends transactional email through ISML templates and B2C Commerce's `dw/net/Mail` API. See the application's [upstream upgrade and rollout guide](../../docs/upstream-upgrade.md) for the deployment sequence and separate storefront/backend configuration.

## Delivery paths

The `pwakit-notify` Custom API accepts authenticated server-side notification requests at `/custom/pwakit-notify/v1/organizations/{organizationId}/notify?siteId={siteId}`. SCAPI enforces the `c_pwakit_notify` scope before invoking the cartridge. Use a dedicated private SLAS client with that scope; never add it to the shopper client. The storefront supplies the dedicated ID through `PWA_KIT_NOTIFY_SLAS_CLIENT_ID` and its secret through the server-only `PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET`.

| Notification type | Template | Behavior |
| --- | --- | --- |
| `password-reset` | `email/passwordReset` | Sends a reset link for an existing registered shopper |
| `passwordless-login` | `email/passwordlessLogin` | Sends a sign-in link for an existing registered shopper |
| `passwordless-registration` | `email/passwordlessRegistration` | Sends a new-shopper registration link |
| `password-registration` | `email/registrationVerification` | Sends the registration verification token |

Password-reset and passwordless-login requests for unknown customers return success without sending an email, to avoid account enumeration. New-shopper registration notifications do not require an existing profile.

For existing-shopper notifications, `data.loginId` contains the verified SLAS callback's `login_id`; `recipient` contains its `email_id`. The cartridge checks the account by login and sends to the contact email, because these values can differ. The storefront requires signed, nonempty `email_id` and `token` claims that match the callback body, plus a signed `login_id` for existing-shopper flows. It never takes the account identity from an unsigned body field or includes it in the email link. Deploy the matching storefront and cartridge contract together.

Guest order lookup uses the separate `sfcc.app.order.sendOrderAccessCode` hook in `hooks.json`. SCAPI invokes it directly; this path does not use a notify-client token. Guest order lookup remains disabled in this application until separately configured.

## Installation requirements

Deploy the cartridge to the reviewed code version, add it to the intended site's cartridge path, and activate or reload the code version so the platform registers its Custom API and hook. Upload and activation are separate operations. CLI reload needs another code version to toggle through.

The preference definitions are supplied in `staticfiles/cartridge/impex/default/meta/system-objecttype-extensions/OrganizationPreferences.xml` and `SitePreferences.xml`. The application includes a focused import archive at `metadata/pwakit-notify`, relative to the application root, with these definitions combined into the platform archive layout. Validate and import that archive, then verify the resulting definitions. See [B2C CLI site imports](https://salesforcecommercecloud.github.io/b2c-developer-tooling/cli/jobs.html#b2c-job-import).

Configure these preferences in Business Manager:

- Organization: `pwakitNotifyEnabled` in the `pwakit` custom preference group. Only explicit `false` disables delivery; an unset value defaults to enabled. The Custom API returns 503 when disabled, and the guest order hook does not send mail.
- Site: `pwakitStorefrontHost` in the `pwakit` custom preference group. Use the shopper-facing hostname without a scheme or trailing slash. Magic-link notification requests fail with 503 when no host can be resolved; the guest order hook can still send an access code without a link.
- Site: `customerServiceEmail` supplies the sender. If absent, the helper uses `no-reply@` plus the site's HTTPS hostname. Configure and verify a suitable sender and platform email delivery before rollout.

The shopper client must allow the storefront callback URIs for the flows that are enabled. This application's reset callback is `/reset-password-callback`, resolved against the storefront origin. Passwordless and registration verification remain disabled unless explicitly configured. Set the dedicated notify client's ID and server-side secret separately on each backend; the notify client's callback configuration does not replace the shopper client's redirect allowlist.

## Verification and diagnostics

After registration, verify the Custom API's availability and required scope. Exercise a registered test shopper's reset flow, confirm email delivery and the link destination, complete the reset, and sign in with the new password. Also verify disabled notifications and missing configuration produce useful failures. Mocked storefront tests do not prove live cartridge or email readiness.

The cartridge writes to the `pwakit-notify` log category. The storefront logs delivery failures with the HTTP status, organization/site identifiers, elapsed time, and upstream correlation ID when supplied. It excludes upstream response bodies, recipients, and tokens from those failure diagnostics. Missing notify credentials produce an explicit configuration error without falling back to shopper credentials.

## Customization

Email subjects live in `cartridge/templates/resources/email.properties`; templates live under `cartridge/templates/default/email/`. The shared sender is `cartridge/scripts/helpers/sendNotification.js`. Preserve the Custom API's scope enforcement, recipient validation, account-enumeration protections, and server-side credential boundary when customizing delivery. Registering a new notification type also requires updating the API schema and its handler.
