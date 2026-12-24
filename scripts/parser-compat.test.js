/*
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

const {execFileSync} = require('child_process')

test('SVG processing preserves case-sensitive attributes and nested paths', () => {
    const script = `
        const processor = require('posthtml-svg-mode')
        processor().process('<svg viewBox="0 0 10 10"><g><path d="M0 0"/></g></svg>')
            .then((result) => process.stdout.write(result.html))
            .catch((error) => { console.error(error); process.exitCode = 1 })
    `
    const output = execFileSync(process.execPath, ['-e', script], {encoding: 'utf8'})
    expect(output).toContain('viewBox="0 0 10 10"')
    expect(output).toContain('<g><path d="M0 0" /></g>')
})
