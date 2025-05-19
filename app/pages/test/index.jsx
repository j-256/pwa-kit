import React, {useMemo, useState} from 'react'
import {useLocation} from 'react-router-dom'
import {useIntl} from 'react-intl'
import {
    Box,
    Text,
    Heading,
    Stack,
    Skeleton,
    Button
} from '@salesforce/retail-react-app/app/components/shared/ui'
import {Code as ChakraCode} from '@chakra-ui/react'
import useEinstein from '@salesforce/retail-react-app/app/hooks/use-einstein'
import useMultiSite from '@salesforce/retail-react-app/app/hooks/use-multi-site'
import {useProductSearch} from '@salesforce/commerce-sdk-react'

const SLOW_REQUEST_DURATION = 3000

// Constants for root category search
const ROOT_CATEGORY_ID = 'root' // or use your actual root category ID if different
const SEARCH_LIMIT = 10

const TestPage = () => {
    const {search, pathname} = useLocation()
    const intl = useIntl()
    const einstein = useEinstein()
    const {locale} = intl
    const {site, locale: multiSiteLocale} = useMultiSite()
    const [loading, setLoading] = useState(false)
    const [slowResult, setSlowResult] = useState(null)

    // Parse query string
    const queryArg = useMemo(() => {
        const params = new URLSearchParams(search)
        return params.get('arg') || ''
    }, [search])

    // Simulate a slow request
    const handleSlowRequest = () => {
        setLoading(true)
        setSlowResult(null)
        setTimeout(() => {
            setSlowResult('This is the result of a simulated slow request.')
            setLoading(false)
        }, SLOW_REQUEST_DURATION)
    }

    // Always call useProductSearch with valid parameters, but don't run automatically
    const {
        data: searchResult,
        isFetching: isSearchFetching,
        isError: isSearchError,
        error: searchError,
        refetch: refetchSearch
    } = useProductSearch(
        {
            parameters: {
                refine: [`cgid=${ROOT_CATEGORY_ID}`],
                limit: SEARCH_LIMIT,
                allImages: true,
                allVariationProperties: true,
                expand: ['prices', 'images', 'variations', 'custom_properties']
            }
        },
        {enabled: false} // Do not run automatically
    )

    // Handler to trigger expensive search (refetch wrapper in this case)
    const handleExpensiveSearch = () => refetchSearch()

    // Print some basic info
    const info = [
        {label: 'Pathname', value: pathname},
        {label: 'Query arg', value: queryArg || <em>(none)</em>},
        {label: 'Active locale', value: multiSiteLocale?.id || locale},
        {label: 'Active currency', value: multiSiteLocale?.preferredCurrency || site?.defaultCurrency || '(unknown)'},
        {label: 'Site ID', value: site?.id || '(none)'},
    ]

    return (
        <Box maxW="600px" mx="auto" mt={10} p={6} borderWidth={1} borderRadius="lg" boxShadow="md">
            <Heading as="h1" size="lg" mb={4}>Test & Debug Page</Heading>
            <Text mb={4} color="gray.600">
                This page is for debugging and development. You can pass an <ChakraCode>arg</ChakraCode> in the query string.
            </Text>
            <Stack spacing={2} mb={6}>
                {info.map((item, i) => (
                    <Box key={i} display="flex" justifyContent="space-between">
                        <Text fontWeight="bold">{item.label}:</Text>
                        <Text>{item.value}</Text>
                    </Box>
                ))}
            </Stack>
            <Box mb={4}>
                <Button onClick={handleSlowRequest} isLoading={loading} loadingText="Loading...">
                    Simulate Slow Request
                </Button>
                <Box mt={3}>
                    {loading && <Skeleton height="20px" width="100%" />}
                    {slowResult && <Text color="green.600">{slowResult}</Text>}
                </Box>
            </Box>
            <Box mb={4}>
                <Button onClick={handleExpensiveSearch} isLoading={isSearchFetching} loadingText="Searching...">
                    Run Root Category Search
                </Button>
                <Box mt={3}>
                    {isSearchFetching && <Skeleton height="40px" width="100%" />}
                    {isSearchError && (
                        <Text color="red.500">Error: {searchError?.message || 'Unknown error'}</Text>
                    )}
                    {!isSearchFetching && searchResult && (
                        <Box>
                            <Text fontWeight="bold" mb={2}>Root Category Search Results ({searchResult.total || 0} found):</Text>
                            <Stack spacing={1}>
                                {(searchResult.hits || []).map((hit) => (
                                    <Box key={hit.productId} p={2} borderWidth={1} borderRadius="md">
                                        <Text fontWeight="bold">{hit.productName}</Text>
                                        <Text fontSize="sm" color="gray.500">ID: {hit.productId}</Text>
                                    </Box>
                                ))}
                            </Stack>
                        </Box>
                    )}
                </Box>
            </Box>
        </Box>
    )
}

export default TestPage
