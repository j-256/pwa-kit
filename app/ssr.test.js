/*
 * Copyright (c) 2023, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

import * as jose from 'jose'
import {getConfig} from '@salesforce/pwa-kit-runtime/utils/ssr-config'
import logger from '@salesforce/pwa-kit-runtime/utils/logger-instance'
import {getServerSetup} from '@salesforce/pwa-kit-runtime/ssr/server/express'

jest.mock('@salesforce/pwa-kit-runtime/utils/logger-instance', () => ({
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn()
}))

// Mock the runtime to prevent server startup during tests
jest.mock('@salesforce/pwa-kit-runtime/ssr/server/express', () => {
    let configureServer
    return {
        getRuntime: jest.fn(() => ({
            createHandler: jest.fn((_options, setup) => {
                configureServer = setup
                return {handler: jest.fn()}
            }),
            serveStaticFile: jest.fn(),
            serveServiceWorker: jest.fn(),
            render: jest.fn()
        })),
        getServerSetup: () => configureServer
    }
})

// Mock other dependencies
jest.mock('@salesforce/pwa-kit-runtime/utils/ssr-config', () => {
    const config = {
        app: {
            login: {
                passwordless: {
                    enabled: true,
                    mode: 'callback',
                    callbackURI: '/passwordless-login-callback',
                    landingPath: '/passwordless-login'
                },
                resetPassword: {
                    mode: 'callback',
                    callbackURI: '/reset-password-callback',
                    landingPath: '/reset-password'
                },
                registrationVerification: {
                    callbackURI: '/registration-verification-callback'
                }
            },
            commerceAPI: {
                proxyPath: '/mobify/proxy/api',
                parameters: {
                    clientId: 'test-client-id',
                    notifyClientId: 'test-notify-client-id',
                    shortCode: 'test-shortcode',
                    organizationId: 'f_ecom_test_001',
                    siteId: 'RefArch'
                }
            }
        }
    }
    return {getConfig: jest.fn(() => config)}
})

jest.mock('@salesforce/pwa-kit-react-sdk/utils/url', () => ({
    getAppOrigin: jest.fn(() => 'https://test-app.com')
}))

jest.mock('@salesforce/pwa-kit-runtime/utils/middleware', () => ({
    defaultPwaKitSecurityHeaders: jest.fn()
}))

jest.mock('helmet', () => jest.fn(() => jest.fn()))
jest.mock('express', () => {
    const mockExpress = jest.fn(() => ({
        use: jest.fn(),
        get: jest.fn(),
        post: jest.fn()
    }))
    mockExpress.json = jest.fn()
    mockExpress.urlencoded = jest.fn()
    return mockExpress
})

jest.mock('commerce-sdk-isomorphic', () => {
    const mockShopperLogin = jest.fn()
    const mockHelpers = {
        loginGuestUser: jest.fn(),
        loginGuestUserPrivate: jest.fn()
    }
    return {ShopperLogin: mockShopperLogin, helpers: mockHelpers}
})

jest.mock('jose', () => ({
    createRemoteJWKSet: jest.fn(() => {
        return jest.fn().mockResolvedValue({
            keys: [
                {
                    kty: 'RSA',
                    use: 'sig',
                    kid: 'test-key-id',
                    n: 'test-modulus',
                    e: 'AQAB'
                }
            ]
        })
    }),
    jwtVerify: jest.fn().mockResolvedValue({
        payload: {
            iss: 'prefix/prefix2/test_001/oauth2',
            aud: 'test-audience',
            exp: Math.floor(Date.now() / 1000) + 3600,
            iat: Math.floor(Date.now() / 1000)
        },
        protectedHeader: {
            alg: 'RS256',
            kid: 'test-key-id'
        }
    }),
    decodeJwt: jest.fn().mockReturnValue({
        iss: 'prefix/prefix2/test_001/oauth2',
        aud: 'test-audience',
        exp: Math.floor(Date.now() / 1000) + 3600,
        iat: Math.floor(Date.now() / 1000)
    })
}))

// Import only the functions we need to test
import {
    validateSlasCallbackToken,
    handleCallback,
    getNotifyToken,
    sendViaB2cCartridge,
    _resetNotifyTokenCacheForTest,
    extractLocaleFromUrl,
    passwordlessLoginCallbackHandler
} from '@salesforce/retail-react-app/app/ssr.js'
import {ShopperLogin, helpers} from 'commerce-sdk-isomorphic'

// Mock environment variables
const originalEnv = process.env

beforeEach(() => {
    process.env = {
        ...originalEnv,
        MARKETING_CLOUD_CLIENT_ID: 'test-client-id',
        MARKETING_CLOUD_CLIENT_SECRET: 'test-client-secret',
        MARKETING_CLOUD_SUBDOMAIN: 'test-subdomain',
        MARKETING_CLOUD_PASSWORDLESS_LOGIN_TEMPLATE: 'passwordless-template',
        MARKETING_CLOUD_RESET_PASSWORD_TEMPLATE: 'reset-password-template'
    }
    jest.clearAllMocks()
})

afterEach(() => {
    process.env = originalEnv
})

describe('validateSlasCallbackToken', () => {
    test('should successfully validate a valid token', async () => {
        const testToken = 'valid-jwt-token'

        const result = await validateSlasCallbackToken(testToken)

        expect(result).toBeDefined()
        expect(result.iss).toBe('prefix/prefix2/test_001/oauth2')

        expect(jose.decodeJwt).toHaveBeenCalledWith(testToken)
        expect(jose.jwtVerify).toHaveBeenCalled()
    })

    test('should throw error for invalid token', async () => {
        const invalidToken = 'invalid-token'

        jose.jwtVerify.mockRejectedValueOnce(new Error('Invalid token signature'))

        await expect(validateSlasCallbackToken(invalidToken)).rejects.toThrow(
            'SLAS Token Validation Error: Invalid token signature'
        )
    })

    test('should throw error for mismatched tenant ID', async () => {
        const testToken = 'token-with-wrong-tenant'

        jose.decodeJwt.mockReturnValueOnce({
            iss: 'prefix/prefix2/wrong_tenant/oauth2'
        })

        await expect(validateSlasCallbackToken(testToken)).rejects.toThrow(
            'The tenant ID in your PWA Kit configuration ("test_001") does not match the tenant ID in the SLAS callback token ("wrong_tenant")'
        )
    })

    test('rejects wrong-tenant token even when SLAS_JWKS_JSON is set', async () => {
        const originalEnvSlas = process.env.SLAS_JWKS_JSON
        process.env.SLAS_JWKS_JSON = JSON.stringify({keys: [{kty: 'RSA', kid: 'local-key'}]})
        jose.decodeJwt.mockReturnValueOnce({
            iss: 'prefix/prefix2/wrong_tenant/oauth2'
        })
        try {
            await expect(validateSlasCallbackToken('wrong-tenant-local-jwks')).rejects.toThrow(
                'The tenant ID in your PWA Kit configuration ("test_001") does not match the tenant ID in the SLAS callback token ("wrong_tenant")'
            )
        } finally {
            if (originalEnvSlas === undefined) {
                delete process.env.SLAS_JWKS_JSON
            } else {
                process.env.SLAS_JWKS_JSON = originalEnvSlas
            }
        }
    })

    test('should handle token with malformed issuer claim', async () => {
        const testToken = 'token-with-malformed-issuer'

        jose.decodeJwt.mockReturnValueOnce({
            iss: 'malformed-issuer'
        })

        // This should attempt to extract tenantId from tokens[2] which would be undefined
        await expect(validateSlasCallbackToken(testToken)).rejects.toThrow()
    })

    test('should handle JWT verification failure', async () => {
        const testToken = 'jwt-verification-failure-token'

        jose.jwtVerify.mockRejectedValueOnce(new Error('JWT verification failed'))

        await expect(validateSlasCallbackToken(testToken)).rejects.toThrow(
            'SLAS Token Validation Error: JWT verification failed'
        )
    })

    test('should handle missing issuer claim', async () => {
        const testToken = 'token-without-issuer'

        jose.decodeJwt.mockReturnValueOnce({
            aud: 'test-audience',
            exp: Math.floor(Date.now() / 1000) + 3600
        })

        await expect(validateSlasCallbackToken(testToken)).rejects.toThrow()
    })
})

describe('handleCallback', () => {
    const makeRes = () => ({
        set: jest.fn(),
        send: jest.fn()
    })

    test('falls through to the renderer for a trusted-agent redirect (code and state present)', () => {
        const req = {query: {code: 'auth_code', state: 'state_abc'}}
        const res = makeRes()
        const next = jest.fn()

        handleCallback(req, res, next)

        // Must reach the React renderer so the callback page can post the result back.
        expect(next).toHaveBeenCalled()
        // OAuth material must never be cached.
        expect(res.set).toHaveBeenCalledWith('Cache-Control', 'no-store')
        expect(res.send).not.toHaveBeenCalled()
    })

    test('short-circuits with a cached empty response when no code or state is present', () => {
        const req = {query: {}}
        const res = makeRes()
        const next = jest.fn()

        handleCallback(req, res, next)

        expect(next).not.toHaveBeenCalled()
        expect(res.set).toHaveBeenCalledWith('Cache-Control', 'max-age=31536000')
        expect(res.send).toHaveBeenCalled()
    })

    test('does not fall through for a standard login redirect that has a code but no state', () => {
        const req = {query: {code: 'auth_code', usid: 'usid_123'}}
        const res = makeRes()
        const next = jest.fn()

        handleCallback(req, res, next)

        expect(next).not.toHaveBeenCalled()
        expect(res.set).toHaveBeenCalledWith('Cache-Control', 'max-age=31536000')
        expect(res.send).toHaveBeenCalled()
    })
})

const TEST_API_PARAMS = {
    clientId: 'test-client-id',
    notifyClientId: 'test-notify-client-id',
    organizationId: 'f_ecom_test_001',
    shortCode: 'test-shortcode',
    siteId: 'RefArch'
}

describe('getNotifyToken', () => {
    beforeEach(() => {
        _resetNotifyTokenCacheForTest()
        process.env.PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET = 'notify-secret'
    })

    afterEach(() => {
        delete process.env.PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET
    })

    test('fetches a token via private client using the notify client credentials', async () => {
        helpers.loginGuestUserPrivate.mockResolvedValueOnce({access_token: 'notify-token-abc'})

        const token = await getNotifyToken(TEST_API_PARAMS)

        expect(token).toBe('notify-token-abc')
        expect(helpers.loginGuestUserPrivate).toHaveBeenCalledTimes(1)
        expect(helpers.loginGuestUser).not.toHaveBeenCalled()
        // Guard against regression: must use the dedicated notify client, not the shopper client
        expect(ShopperLogin).toHaveBeenCalledWith(
            expect.objectContaining({
                parameters: expect.objectContaining({clientId: 'test-notify-client-id'})
            })
        )
        expect(helpers.loginGuestUserPrivate).toHaveBeenCalledWith(
            expect.objectContaining({
                credentials: {clientSecret: 'notify-secret'}
            })
        )
    })

    test('throws when notifyClientId is missing from apiParams', async () => {
        const paramsWithoutNotifyClient = {...TEST_API_PARAMS}
        delete paramsWithoutNotifyClient.notifyClientId
        await expect(getNotifyToken(paramsWithoutNotifyClient)).rejects.toThrow(
            'commerceAPI.parameters.notifyClientId (config) and PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET (env) are required'
        )
    })

    test('throws when PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET is not set', async () => {
        delete process.env.PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET
        await expect(getNotifyToken(TEST_API_PARAMS)).rejects.toThrow(
            'commerceAPI.parameters.notifyClientId (config) and PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET (env) are required'
        )
    })

    test('returns cached token without making a new SLAS call', async () => {
        helpers.loginGuestUserPrivate.mockResolvedValue({access_token: 'cached-token'})

        const first = await getNotifyToken(TEST_API_PARAMS)
        const second = await getNotifyToken(TEST_API_PARAMS)

        expect(first).toBe('cached-token')
        expect(second).toBe('cached-token')
        expect(helpers.loginGuestUserPrivate).toHaveBeenCalledTimes(1)
    })
})

describe('sendViaB2cCartridge', () => {
    let fetchSpy

    beforeEach(() => {
        _resetNotifyTokenCacheForTest()
        process.env.PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET = 'notify-secret'
        helpers.loginGuestUserPrivate.mockResolvedValue({access_token: 'notify-token'})
        fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(() =>
            Promise.resolve({
                ok: true,
                json: jest.fn().mockResolvedValue({success: true}),
                text: jest.fn().mockResolvedValue('')
            })
        )
    })

    afterEach(() => {
        delete process.env.PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET
        fetchSpy.mockRestore()
    })

    const mockFetchOk = (body = {success: true}) => {
        fetchSpy.mockResolvedValueOnce({
            ok: true,
            json: jest.fn().mockResolvedValue(body),
            text: jest.fn().mockResolvedValue(JSON.stringify(body))
        })
    }

    const mockFetchError = (status, body = '') => {
        fetchSpy.mockResolvedValueOnce({
            ok: false,
            status,
            text: jest.fn().mockResolvedValue(body)
        })
    }

    test('sends passwordless-login with correct payload', async () => {
        mockFetchOk({success: true, data: {magicLink: 'https://example.com/magic'}})

        const result = await sendViaB2cCartridge(
            'passwordless-login',
            'user@example.com',
            {magicLinkPath: '/en-US/passwordless?token=abc'},
            TEST_API_PARAMS
        )

        expect(result).toEqual({success: true, data: {magicLink: 'https://example.com/magic'}})
        const [url, opts] = fetchSpy.mock.calls[0]
        expect(url).toContain('/f_ecom_test_001/notify')
        const sentBody = JSON.parse(opts.body)
        expect(sentBody.type).toBe('passwordless-login')
        expect(sentBody.recipient).toBe('user@example.com')
        expect(sentBody.data.magicLinkPath).toBe('/en-US/passwordless?token=abc')
        expect(opts.headers['Authorization']).toBe('Bearer notify-token')
    })

    test('sends password-reset with correct payload', async () => {
        mockFetchOk()

        await sendViaB2cCartridge(
            'password-reset',
            'user@example.com',
            {magicLinkPath: '/en-US/reset-password?token=xyz'},
            TEST_API_PARAMS
        )

        const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body)
        expect(sentBody.type).toBe('password-reset')
    })

    test('sends password-registration with correct payload', async () => {
        mockFetchOk()

        await sendViaB2cCartridge(
            'password-registration',
            'user@example.com',
            {token: '123456'},
            TEST_API_PARAMS
        )

        const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body)
        expect(sentBody.type).toBe('password-registration')
        expect(sentBody.data.token).toBe('123456')
    })

    test('sends glo-access-code with correct payload', async () => {
        mockFetchOk()

        await sendViaB2cCartridge(
            'glo-access-code',
            'user@example.com',
            {orderNo: 'ORDER123', accessCode: 'ABCD1234'},
            TEST_API_PARAMS
        )

        const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body)
        expect(sentBody.type).toBe('glo-access-code')
        expect(sentBody.data.orderNo).toBe('ORDER123')
        expect(sentBody.data.accessCode).toBe('ABCD1234')
    })

    test('retries with a fresh token on 401 and succeeds', async () => {
        helpers.loginGuestUserPrivate
            .mockResolvedValueOnce({access_token: 'stale-token'})
            .mockResolvedValueOnce({access_token: 'fresh-token'})
        // First fetch: 401 with stale token; second fetch: 200 with fresh token
        fetchSpy
            .mockResolvedValueOnce({ok: false, status: 401, text: jest.fn().mockResolvedValue('')})
            .mockResolvedValueOnce({
                ok: true,
                json: jest.fn().mockResolvedValue({success: true}),
                text: jest.fn().mockResolvedValue('')
            })

        const result = await sendViaB2cCartridge(
            'password-registration',
            'user@example.com',
            {token: '654321'},
            TEST_API_PARAMS
        )

        expect(result).toEqual({success: true})
        expect(fetchSpy).toHaveBeenCalledTimes(2)
        const [, retryOpts] = fetchSpy.mock.calls[1]
        expect(retryOpts.headers['Authorization']).toBe('Bearer fresh-token')
    })

    test('logs actionable delivery failures without upstream bodies or shopper credentials', async () => {
        const logError = jest.spyOn(logger, 'error').mockImplementation(() => {})
        mockFetchError(503, 'email=user@example.com&token=fixture-secret-token')
        try {
            await expect(
                sendViaB2cCartridge(
                    'password-reset',
                    'user@example.com',
                    {magicLinkPath: '/reset-password?token=fixture-secret-token'},
                    TEST_API_PARAMS
                )
            ).rejects.toThrow('pwakit-notify returned 503')
            const diagnostics = JSON.stringify(logError.mock.calls)
            expect(diagnostics).not.toContain('user@example.com')
            expect(diagnostics).not.toContain('fixture-secret-token')
            expect(logError).toHaveBeenCalledWith(
                'Transactional email delivery failed',
                expect.objectContaining({
                    namespace: 'pwakit-notify',
                    additionalProperties: expect.objectContaining({status: 503})
                })
            )
        } finally {
            logError.mockRestore()
        }
    })

    test('throws on 5xx without clearing token cache', async () => {
        mockFetchError(503, 'Service Unavailable')

        await expect(
            sendViaB2cCartridge(
                'password-registration',
                'user@example.com',
                {token: '999'},
                TEST_API_PARAMS
            )
        ).rejects.toThrow('pwakit-notify returned 503')

        // Token should still be cached (503 is not 401)
        helpers.loginGuestUserPrivate.mockClear()
        mockFetchOk()
        await sendViaB2cCartridge(
            'password-registration',
            'user@example.com',
            {token: '111'},
            TEST_API_PARAMS
        )
        expect(helpers.loginGuestUserPrivate).not.toHaveBeenCalled()
    })

    test('appends locale to URL when provided in apiParams', async () => {
        mockFetchOk()

        await sendViaB2cCartridge(
            'password-registration',
            'user@example.com',
            {token: '123'},
            {
                ...TEST_API_PARAMS,
                locale: 'fr-FR'
            }
        )

        const [url] = fetchSpy.mock.calls[0]
        expect(url).toContain('&locale=fr-FR')
    })

    test('omits locale from URL when not provided', async () => {
        mockFetchOk()

        await sendViaB2cCartridge(
            'password-registration',
            'user@example.com',
            {token: '123'},
            TEST_API_PARAMS
        )

        const [url] = fetchSpy.mock.calls[0]
        expect(url).not.toContain('locale')
    })
})

describe('passwordlessLoginCallback route handler', () => {
    let mockRes
    let fetchSpy

    beforeEach(() => {
        _resetNotifyTokenCacheForTest()
        process.env.PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET = 'notify-secret'
        helpers.loginGuestUserPrivate.mockResolvedValue({access_token: 'notify-token'})
        fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: jest.fn().mockResolvedValue({success: true}),
            text: jest.fn().mockResolvedValue('')
        })
        mockRes = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        }
    })

    afterEach(() => {
        delete process.env.PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET
        fetchSpy.mockRestore()
    })

    const makeReq = ({body = {}, headers = {}, query = {}} = {}) => ({body, headers, query})

    test('does not send a notification when passwordless login is disabled', async () => {
        const base = getConfig()
        getConfig.mockReturnValueOnce({
            ...base,
            app: {
                ...base.app,
                login: {
                    ...base.app.login,
                    passwordless: {...base.app.login.passwordless, enabled: false}
                }
            }
        })
        await passwordlessLoginCallbackHandler(
            {
                body: {email_id: 'user@example.com', token: 'tok'},
                headers: {'x-slas-callback-token': 'valid-token'},
                query: {}
            },
            mockRes
        )
        expect(mockRes.status).toHaveBeenCalledWith(400)
        expect(fetchSpy).not.toHaveBeenCalled()
    })

    test('returns 400 when x-slas-callback-token header is missing', async () => {
        const req = makeReq({body: {email_id: 'user@example.com', token: 'tok'}})
        await passwordlessLoginCallbackHandler(req, mockRes)
        expect(mockRes.status).toHaveBeenCalledWith(400)
        expect(mockRes.json).toHaveBeenCalledWith({error: 'Missing x-slas-callback-token header'})
    })

    test('returns 401 when email_id in body does not match token claim', async () => {
        jose.jwtVerify.mockResolvedValueOnce({
            payload: {iss: 'prefix/prefix2/test_001/oauth2', email_id: 'real@example.com'}
        })
        const req = makeReq({
            body: {email_id: 'attacker@evil.com', token: 'tok'},
            headers: {'x-slas-callback-token': 'valid-token'}
        })
        await passwordlessLoginCallbackHandler(req, mockRes)
        expect(mockRes.status).toHaveBeenCalledWith(401)
        expect(mockRes.json).toHaveBeenCalledWith({
            error: 'callback body fields do not match SLAS callback token claims'
        })
    })

    test('sends passwordless-registration type when register=true and email_id matches', async () => {
        jose.jwtVerify.mockResolvedValueOnce({
            payload: {
                iss: 'prefix/prefix2/test_001/oauth2',
                email_id: 'user@example.com',
                token: 'tok',
                login_id: 'shopper-login'
            }
        })
        const req = makeReq({
            body: {email_id: 'user@example.com', token: 'tok'},
            headers: {'x-slas-callback-token': 'valid-token'},
            query: {register: 'true'}
        })
        await passwordlessLoginCallbackHandler(req, mockRes)
        expect(fetchSpy).toHaveBeenCalled()
        const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body)
        expect(sentBody.type).toBe('passwordless-registration')
    })

    test('sends passwordless-login type when register param is absent and email_id matches', async () => {
        jose.jwtVerify.mockResolvedValueOnce({
            payload: {
                iss: 'prefix/prefix2/test_001/oauth2',
                email_id: 'user@example.com',
                token: 'tok',
                login_id: 'shopper-login'
            }
        })
        const req = makeReq({
            body: {email_id: 'user@example.com', token: 'tok'},
            headers: {'x-slas-callback-token': 'valid-token'},
            query: {}
        })
        await passwordlessLoginCallbackHandler(req, mockRes)
        expect(fetchSpy).toHaveBeenCalled()
        const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body)
        expect(sentBody.type).toBe('passwordless-login')
    })

    test.each([
        [{}, 'passwordless-login'],
        [{register: 'true'}, 'passwordless-registration']
    ])(
        'keeps the shopper email out of the magic link for %j notify type',
        async (query, expectedType) => {
            const email = 'shopper+tag@example.com'
            jose.jwtVerify.mockResolvedValueOnce({
                payload: {
                    iss: 'prefix/prefix2/test_001/oauth2',
                    email_id: email,
                    token: 'tok',
                    login_id: 'shopper-login'
                }
            })
            const req = makeReq({
                body: {email_id: email, token: 'tok'},
                headers: {'x-slas-callback-token': 'valid-token'},
                query
            })
            await passwordlessLoginCallbackHandler(req, mockRes)
            const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body)
            expect(sentBody.type).toBe(expectedType)
            expect(sentBody.data.magicLinkPath).not.toContain('login_id')
            expect(sentBody.data.magicLinkPath).not.toContain(encodeURIComponent(email))
            expect(sentBody.data.magicLinkPath).not.toContain(email)
            expect(sentBody.data.magicLinkPath).toContain('token=tok')
        }
    )
})

describe('extractLocaleFromUrl', () => {
    test('extracts locale from absolute URL', () => {
        expect(extractLocaleFromUrl('https://mystore.com/en-US/account')).toBe('en-US')
    })

    test('extracts locale from relative path', () => {
        expect(extractLocaleFromUrl('/fr-FR/login')).toBe('fr-FR')
    })

    test('extracts locale from root locale path', () => {
        expect(extractLocaleFromUrl('/en-US')).toBe('en-US')
    })

    test('returns null for path without locale', () => {
        expect(extractLocaleFromUrl('/account')).toBeNull()
    })

    test('returns null for null input', () => {
        expect(extractLocaleFromUrl(null)).toBeNull()
    })

    test('returns null for empty string', () => {
        expect(extractLocaleFromUrl('')).toBeNull()
    })
})

describe('Shopper Agent route registration', () => {
    test('does not expose the token bridge when Commerce Agent is disabled', () => {
        const app = {use: jest.fn(), get: jest.fn(), post: jest.fn()}
        getServerSetup()(app)
        const bridgeIsRegistered = app.post.mock.calls.some(
            ([route]) => route === '/api/agent/identity/bridge'
        )
        expect(bridgeIsRegistered).toBe(false)
    })
})

const getRouteHandler = (method, path) => {
    const app = {use: jest.fn(), get: jest.fn(), post: jest.fn()}
    getServerSetup()(app)
    return app[method].mock.calls.find(([route]) => route === path)[1]
}

test('redirects the sitemap alias to the index', () => {
    const redirect = jest.fn()
    getRouteHandler('get', '/sitemap.xml')({}, {redirect})
    expect(redirect).toHaveBeenCalledWith(301, '/sitemap_index.xml')
})

const makeCallbackResponse = () => ({
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
    setHeader: jest.fn()
})

describe('signed notification callback fields', () => {
    let fetchSpy
    const claims = {
        iss: 'prefix/prefix2/test_001/oauth2',
        email_id: 'contact@example.com',
        login_id: 'shopper-login',
        token: 'signed-reset-token'
    }
    const makeRequest = (body = {}) => ({
        headers: {'x-slas-callback-token': 'signed-callback'},
        query: {},
        body: {email_id: claims.email_id, token: claims.token, ...body}
    })

    beforeEach(() => {
        _resetNotifyTokenCacheForTest()
        process.env.PWA_KIT_NOTIFY_SLAS_CLIENT_SECRET = 'notify-secret'
        helpers.loginGuestUserPrivate.mockResolvedValue({access_token: 'notify-token'})
        fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: jest.fn().mockResolvedValue({success: true})
        })
    })

    afterEach(() => fetchSpy.mockRestore())

    test.each([
        ['/reset-password-callback', {email_id: 'other@example.com'}, claims],
        ['/reset-password-callback', {token: 'unsigned-token'}, claims],
        ['/reset-password-callback', {}, {iss: claims.iss}],
        ['/passwordless-login-callback', {token: 'unsigned-token'}, claims],
        [
            '/registration-verification-callback',
            {email_id: undefined, token: undefined},
            {iss: claims.iss}
        ]
    ])('rejects missing or mismatched claims at %s', async (path, body, payload) => {
        jose.jwtVerify.mockResolvedValueOnce({payload})
        const res = makeCallbackResponse()
        await getRouteHandler('post', path)(makeRequest(body), res)
        expect(res.status).toHaveBeenCalledWith(401)
        expect(fetchSpy).not.toHaveBeenCalled()
    })

    test.each(['/reset-password-callback', '/passwordless-login-callback'])(
        'sends to the signed email without requiring a separate login claim at %s',
        async (path) => {
            jose.jwtVerify.mockResolvedValueOnce({payload: {...claims, login_id: undefined}})
            const res = makeCallbackResponse()
            await getRouteHandler('post', path)(makeRequest({login_id: 'unsigned-login'}), res)
            expect(res.json).toHaveBeenCalledWith({success: true})
            const sent = JSON.parse(fetchSpy.mock.calls[0][1].body)
            expect(sent.recipient).toBe(claims.email_id)
            expect(sent.data).not.toHaveProperty('loginId')
            expect(sent.data.magicLinkPath).toContain(claims.token)
            expect(sent.data.magicLinkPath).not.toContain(claims.login_id)
        }
    )
})

describe('Salesforce Payments metadata route', () => {
    let fetchSpy
    let previousPayments

    beforeEach(() => {
        previousPayments = getConfig().app.sfPayments
        fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: jest.fn().mockResolvedValue({
                paymentMethodTypes: {card: {images: [{src: '/icons/card.svg'}]}}
            })
        })
    })

    afterEach(() => {
        getConfig().app.sfPayments = previousPayments
        fetchSpy.mockRestore()
    })

    test.each([
        [false, ''],
        [false, 'https://payments.example.com/metadata'],
        [true, '']
    ])('does not fetch when enabled=%s and metadataUrl=%s', async (enabled, metadataUrl) => {
        getConfig().app.sfPayments = {enabled, metadataUrl}
        const res = makeCallbackResponse()
        await getRouteHandler('get', '/api/payment-metadata')({}, res)
        expect(res.status).toHaveBeenCalledWith(503)
        expect(fetchSpy).not.toHaveBeenCalled()
    })

    test('fetches configured metadata and makes icon paths absolute when enabled', async () => {
        const metadataUrl = 'https://payments.example.com/metadata'
        getConfig().app.sfPayments = {enabled: true, metadataUrl}
        const res = makeCallbackResponse()
        await getRouteHandler('get', '/api/payment-metadata')({}, res)
        expect(fetchSpy).toHaveBeenCalledWith(metadataUrl, {headers: {Accept: 'application/json'}})
        expect(res.json).toHaveBeenCalledWith({
            paymentMethodTypes: {
                card: {
                    images: [
                        {
                            src: 'https://payments.example.com/on/demandware.static/Sites-Site/-/-/internal/icons/card.svg'
                        }
                    ]
                }
            }
        })
    })
})
