# Storefront preview

[View the Womens category](cover.png) with the public Retail React App demo catalog. The capture uses a fresh Chromium session at 1440 by 1000 CSS pixels and 4x pixel density.

```sh
npm ci
npx playwright install chromium --only-shell
npm run capture:cover
```

Leave port 3000 free and allow network access to the public demo. The command builds the storefront with [the public client configuration](../../config/cover.js) and starts a local server without loading private environment files. It declines optional tracking and waits for the category heading, visible product images, and fonts. A failed capture leaves the previous image intact.

Review the image and any generated translation changes before committing. When upgrading the storefront, compare the demo client and proxy settings with the upstream Retail React App. A manual CI run also produces a downloadable project cover for review.
