// Start the local storefront without loading private overlays or opening a browser
const openPath = require.resolve('open')
require(openPath)
require.cache[openPath].exports = async () => {}
const {getConfig} = require('@salesforce/pwa-kit-runtime/utils/ssr-config')
const config = getConfig()
if (process.env.DEPLOY_TARGET !== 'cover' || config.app.useSLASPrivateClient !== false) {
    throw new Error('Cover capture requires the public demo client')
}
process.env.MRT_ENABLE_HTTPONLY_SESSION_COOKIES = String(
    config.ssrParameters.enableHttpOnlySessionCookies ?? false
)
require('@babel/register')({
    extensions: ['.js', '.jsx', '.ts', '.tsx'],
    ignore: [/node_modules\/(?!@salesforce\/(?!pwa-kit-dev\/))/]
})
require('../app/ssr.js')
