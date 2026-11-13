import React from 'react'
import {render, screen, within} from '@testing-library/react'
import {IntlProvider} from 'react-intl'
import {StaticRouter} from 'react-router-dom'
import {ChakraProvider} from '@chakra-ui/react'
import {MultiSiteProvider} from '@salesforce/retail-react-app/app/contexts'
import {useDNT, useProductSearch} from '@salesforce/commerce-sdk-react'
import TestPage from '.'

jest.mock('@salesforce/commerce-sdk-react', () => ({
    ...jest.requireActual('@salesforce/commerce-sdk-react'),
    useDNT: jest.fn(),
    useProductSearch: jest.fn()
}))

const originalHydrating = window.__HYDRATING__
const renderPage = () =>
    render(
        <IntlProvider locale="en-US">
            <StaticRouter location="/test">
                <ChakraProvider>
                    <MultiSiteProvider
                        site={{id: 'RefArchJ'}}
                        locale={{id: 'en-US', preferredCurrency: 'USD'}}
                        buildUrl={(path) => path}
                    >
                        <TestPage />
                    </MultiSiteProvider>
                </ChakraProvider>
            </StaticRouter>
        </IntlProvider>
    )

beforeEach(() => {
    useDNT.mockReturnValue({selectedDnt: true, effectiveDnt: false, updateDnt: jest.fn()})
    useProductSearch.mockReturnValue({data: {hits: []}, isFetching: false, refetch: jest.fn()})
})

afterEach(() => {
    window.__HYDRATING__ = originalHydrating
    jest.clearAllMocks()
})

test('keeps persisted DNT values out of the first client render during hydration', () => {
    window.__HYDRATING__ = true
    renderPage()
    for (const label of ['DNT Selected:', 'DNT Effective:']) {
        const row = screen.getByText(label).parentElement
        expect(within(row).getByText('(unset)')).toBeInTheDocument()
    }
})

test('shows the selected and effective DNT values after hydration', () => {
    window.__HYDRATING__ = false
    renderPage()
    expect(
        within(screen.getByText('DNT Selected:').parentElement).getByText('true')
    ).toBeInTheDocument()
    expect(
        within(screen.getByText('DNT Effective:').parentElement).getByText('false')
    ).toBeInTheDocument()
})
