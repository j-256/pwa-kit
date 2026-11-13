/*
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

import fs from 'fs'
import path from 'path'
import vm from 'vm'

const source = fs.readFileSync(
    path.join(
        __dirname,
        '../../cartridges/app_pwakit_base/cartridge/rest-apis/pwakit-notify/Notify.js'
    ),
    'utf8'
)

const invokeNotify = (body, {registered = true, enabled = true} = {}) => {
    const response = {}
    const send = jest.fn(() => ({}))
    const getCustomerByLogin = jest.fn((email) =>
        email === 'shopper@example.com' ? {registered} : null
    )
    const modules = {
        'dw/system/RESTResponseMgr': {
            createSuccess: (data) => ({render: () => Object.assign(response, {status: 200, data})}),
            createError: (status, type) => ({render: () => Object.assign(response, {status, type})})
        },
        'dw/web/Resource': {msg: (_key, _bundle, fallback) => fallback},
        'dw/system/System': {
            getPreferences: () => ({getCustom: () => ({pwakitNotifyEnabled: enabled})})
        },
        'dw/system/Logger': {getLogger: () => ({debug: jest.fn()})},
        'dw/customer/CustomerMgr': {getCustomerByLogin},
        '*/cartridge/scripts/helpers/getStorefrontHost': () => 'store.example.com',
        '*/cartridge/scripts/helpers/sendNotification': {send}
    }
    const sandbox = {
        exports: {},
        request: {httpParameterMap: {requestBodyAsString: JSON.stringify(body)}},
        require: (name) => {
            if (!(name in modules)) throw new Error(`Unexpected cartridge dependency: ${name}`)
            return modules[name]
        }
    }
    vm.runInNewContext(source, sandbox, {filename: 'Notify.js'})
    sandbox.exports.notify()
    return {response, send, getCustomerByLogin}
}

const makeNotification = (type, data = {}) => ({
    type,
    recipient: 'shopper@example.com',
    data: {magicLinkPath: '/account?token=fixture-token', ...data}
})

describe.each(['password-reset', 'passwordless-login'])('%s cartridge delivery', (type) => {
    test('looks up the recipient email as the login without a separate login identity', () => {
        const {response, send, getCustomerByLogin} = invokeNotify(makeNotification(type))
        expect(response.status).toBe(200)
        expect(getCustomerByLogin).toHaveBeenCalledWith('shopper@example.com')
        expect(send).toHaveBeenCalledWith(
            'shopper@example.com',
            expect.any(String),
            expect.any(String),
            expect.objectContaining({
                magicLink: 'https://store.example.com/account?token=fixture-token'
            })
        )
    })

    test('succeeds without sending for an unknown login', () => {
        const {response, send} = invokeNotify({
            ...makeNotification(type),
            recipient: 'unknown@example.com'
        })
        expect(response).toEqual({status: 200, data: {success: true}})
        expect(send).not.toHaveBeenCalled()
    })

    test('succeeds without sending for an unregistered customer', () => {
        const {response, send} = invokeNotify(makeNotification(type), {registered: false})
        expect(response).toEqual({status: 200, data: {success: true}})
        expect(send).not.toHaveBeenCalled()
    })

    test.each(['', 'invalid-email', 'shopper@example.com\r\nBcc: other@example.com'])(
        'rejects an invalid recipient: %s',
        (recipient) => {
            const {response, send, getCustomerByLogin} = invokeNotify({
                ...makeNotification(type),
                recipient
            })
            expect(response.status).toBe(400)
            expect(send).not.toHaveBeenCalled()
            expect(getCustomerByLogin).not.toHaveBeenCalled()
        }
    )
})

test('registration does not require an existing customer', () => {
    const {response, send, getCustomerByLogin} = invokeNotify(
        makeNotification('passwordless-registration')
    )
    expect(response.status).toBe(200)
    expect(send).toHaveBeenCalled()
    expect(getCustomerByLogin).not.toHaveBeenCalled()
})

test('disabled notifications perform no account lookup or delivery', () => {
    const {response, send, getCustomerByLogin} = invokeNotify(makeNotification('password-reset'), {
        enabled: false
    })
    expect(response.status).toBe(503)
    expect(send).not.toHaveBeenCalled()
    expect(getCustomerByLogin).not.toHaveBeenCalled()
})
