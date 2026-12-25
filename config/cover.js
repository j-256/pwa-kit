/* eslint-disable @typescript-eslint/no-var-requires */
const project = require('./default')

// Public demo client and catalog from the upstream Retail React App
const siteId = 'RefArch'
const parameters = {
    clientId: 'c9c45bfd-0ed3-4aa2-9971-40f88962b836',
    organizationId: 'f_ecom_zzrf_001',
    shortCode: 'kv7kzm78',
    siteId
}
const imageHost = 'zzrf-001.dx.commercecloud.salesforce.com'

module.exports = {
    ...project,
    app: {
        ...project.app,
        useSLASPrivateClient: false,
        defaultSite: siteId,
        sites: [{id: siteId, l10n: project.app.sites[0].l10n}],
        commerceAPI: {...project.app.commerceAPI, parameters},
        storeLocatorEnabled: false
    },
    ssrParameters: {
        ...project.ssrParameters,
        proxyConfigs: [
            {host: `${parameters.shortCode}.api.commercecloud.salesforce.com`, path: 'api'},
            {host: imageHost, path: 'ocapi'}
        ]
    },
    custom: {...project.custom, imageHost}
}
