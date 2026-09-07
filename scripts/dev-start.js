#!/usr/bin/env node
/*
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */
/* eslint-disable @typescript-eslint/no-var-requires */

/*
 * Local dev entry for `npm start`. Loads .env / .env.<DEPLOY_TARGET> so the SSR
 * child that pwa-kit-dev spawns (babel-node app/ssr.js) inherits the resolved
 * values before getConfig() runs, then delegates to `pwa-kit-dev start`. Unlike
 * the extensibility repo's dev-server.js this does not hand-roll the server --
 * the local app source needs no node_modules transpile. See .env.example
 */
const path = require('path')
const {spawnSync} = require('child_process')

require('../config/load-env').loadEnv()

const CLI_PATH = path.join(
    __dirname,
    '..',
    'node_modules',
    '@salesforce',
    'pwa-kit-dev',
    'bin',
    'pwa-kit-dev.js'
)

function main() {
    const result = spawnSync(process.execPath, [CLI_PATH, 'start', ...process.argv.slice(2)], {
        stdio: 'inherit',
        env: process.env
    })
    if (result.error) {
        console.error(`dev-start: failed to launch pwa-kit-dev: ${result.error.message}`)
        process.exit(1)
    }
    process.exit(result.status == null ? 1 : result.status)
}

if (require.main === module) main()

module.exports = {CLI_PATH}
