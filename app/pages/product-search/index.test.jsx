import React from 'react'
import {rest} from 'msw'
import {screen} from '@testing-library/react'
import {useProductSearch} from '@salesforce/commerce-sdk-react'
import {mockedEmptyCustomerProductList} from '@salesforce/retail-react-app/app/mocks/mock-data'
import {renderWithProviders} from '../../utils/test-utils'
import ProductSearchPage from '.'

jest.mock('@salesforce/commerce-sdk-react', () => ({
    ...jest.requireActual('@salesforce/commerce-sdk-react'),
    useProductSearch: jest.fn()
}))

const ERROR_MESSAGE = 'Search is unavailable'
const originalHydrating = window.__HYDRATING__

beforeEach(() => {
    window.history.pushState({}, '', '/product-search?q=shirt&limit=3')
    global.server.use(
        rest.get('*/customers/:customerId/product-lists', (req, res, ctx) =>
            res(ctx.status(200), ctx.json(mockedEmptyCustomerProductList))
        )
    )
})

afterEach(() => {
    window.__HYDRATING__ = originalHydrating
    jest.clearAllMocks()
})

test('hides transient search errors during hydration', () => {
    window.__HYDRATING__ = true
    useProductSearch.mockReturnValue({
        data: undefined,
        error: new Error(ERROR_MESSAGE),
        isError: true,
        isLoading: false
    })

    renderWithProviders(<ProductSearchPage />, {wrapperProps: {isGuest: true}})

    expect(screen.queryByText(`Error: ${ERROR_MESSAGE}`)).not.toBeInTheDocument()
})

test('shows search errors after hydration', () => {
    window.__HYDRATING__ = false
    useProductSearch.mockReturnValue({
        data: undefined,
        error: new Error(ERROR_MESSAGE),
        isError: true,
        isLoading: false
    })

    renderWithProviders(<ProductSearchPage />, {wrapperProps: {isGuest: true}})

    expect(screen.getByText(`Error: ${ERROR_MESSAGE}`)).toBeInTheDocument()
})

test('hides empty results during hydration', () => {
    window.__HYDRATING__ = true
    useProductSearch.mockReturnValue({
        data: undefined,
        isError: false,
        isLoading: false
    })

    renderWithProviders(<ProductSearchPage />, {wrapperProps: {isGuest: true}})

    expect(screen.queryByText('No products found.')).not.toBeInTheDocument()
})

test('shows one loading skeleton per requested result after hydration', () => {
    window.__HYDRATING__ = false
    useProductSearch.mockReturnValue({
        data: undefined,
        isError: false,
        isLoading: true
    })

    const {container} = renderWithProviders(<ProductSearchPage />, {
        wrapperProps: {isGuest: true}
    })

    expect(container.querySelectorAll('.chakra-skeleton')).toHaveLength(3)
})
