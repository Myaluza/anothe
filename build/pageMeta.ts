import type { Product } from '../src/types/product.ts'
import { SHOP_NAME } from '../src/config.ts'
import { formatCurrency } from '../src/utils/formatCurrency.ts'
import { isInStock, lowestPrice } from '../src/utils/productHelpers.ts'

// What link previews (WhatsApp, Facebook, …) and search engines read about each page.
// They don't run the site's code, so this has to be in the HTML file itself.

// WhatsApp and Facebook show this shape as a large preview.
export const SHARE_IMAGE = { width: 1200, height: 630 }

const SHOP_DESCRIPTION = 'Skincare, makeup and fragrance. Browse, add to cart and order on WhatsApp.'
const DEFAULT_IMAGE = '/images/share/shop.jpg'

export interface PageMeta {
    path: string
    title: string // browser tab and search result; matches useDocumentTitle
    shareTitle: string
    description: string
    image: string
    imageAlt: string
    type: 'website' | 'product'
    structuredData?: object
}

export function shareImagePath(product: Product): string {
    return `/images/share/${product.slug}.jpg`
}

function productDescription(product: Product): string {
    const prices = new Set(product.variants.map(v => v.price))
    const price = `${prices.size > 1 ? 'From ' : ''}${formatCurrency(lowestPrice(product))}`
    return [isInStock(product) ? price : `Sold out · ${price}`, product.description].filter(Boolean).join(' · ')
}

function productPage(product: Product, siteUrl: string): PageMeta {
    const path = `/product/${product.slug}`
    return {
        path,
        title: `${product.name} · ${SHOP_NAME}`,
        shareTitle: product.name,
        description: productDescription(product),
        image: shareImagePath(product),
        imageAlt: product.name,
        type: 'product',
        // https://developers.google.com/search/docs/appearance/structured-data/product
        structuredData: {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            description: product.description,
            category: product.category,
            image: siteUrl + shareImagePath(product),
            url: siteUrl + path,
            offers: product.variants.map(variant => ({
                '@type': 'Offer',
                name: variant.label,
                price: (variant.price / 100).toFixed(2),
                priceCurrency: 'ZAR',
                availability: `https://schema.org/${variant.inStock ? 'InStock' : 'OutOfStock'}`,
                url: siteUrl + path,
            })),
        },
    }
}

// Every page that should be found and shared. The cart, checkout and confirmation are left out.
export function sitePages(products: Product[], siteUrl: string): PageMeta[] {
    return [
        {
            path: '/',
            title: SHOP_NAME,
            shareTitle: SHOP_NAME,
            description: SHOP_DESCRIPTION,
            image: DEFAULT_IMAGE,
            imageAlt: SHOP_NAME,
            type: 'website',
            structuredData: {
                '@context': 'https://schema.org',
                '@type': 'OnlineStore',
                name: SHOP_NAME,
                description: SHOP_DESCRIPTION,
                url: `${siteUrl}/`,
            },
        },
        {
            path: '/about',
            title: `About & FAQ · ${SHOP_NAME}`,
            shareTitle: `About ${SHOP_NAME}`,
            description: `Delivery, collection, returns and answers to common questions about ordering from ${SHOP_NAME}.`,
            image: DEFAULT_IMAGE,
            imageAlt: SHOP_NAME,
            type: 'website',
        },
        ...products.map(product => productPage(product, siteUrl)),
    ]
}

function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function headTags(page: PageMeta, siteUrl: string): string {
    const url = siteUrl + page.path
    const property = (name: string, content: string | number) => `<meta property="${name}" content="${escapeHtml(String(content))}" />`
    const tags = [
        `<title>${escapeHtml(page.title)}</title>`,
        `<meta name="description" content="${escapeHtml(page.description)}" />`,
        `<link rel="canonical" href="${escapeHtml(url)}" />`,
        property('og:type', page.type),
        property('og:site_name', SHOP_NAME),
        property('og:locale', 'en_ZA'),
        property('og:title', page.shareTitle),
        property('og:description', page.description),
        property('og:url', url),
        property('og:image', siteUrl + page.image),
        property('og:image:width', SHARE_IMAGE.width),
        property('og:image:height', SHARE_IMAGE.height),
        property('og:image:alt', page.imageAlt),
        '<meta name="twitter:card" content="summary_large_image" />',
    ]
    if (page.structuredData) {
        // "<" is escaped so text such as "</script>" in a description can't end the block early.
        const json = JSON.stringify(page.structuredData).replace(/</g, '\\u003c')
        tags.push(`<script type="application/ld+json">${json}</script>`)
    }
    return tags.join('\n    ')
}

const META_BLOCK = /<!-- page-meta -->[\s\S]*?<!-- \/page-meta -->/

// Swaps the general tags in index.html for the page's own.
export function renderPage(template: string, page: PageMeta, siteUrl: string): string {
    if (!META_BLOCK.test(template)) {
        throw new Error('index.html is missing its <!-- page-meta --> … <!-- /page-meta --> block')
    }
    // A function, because "$" in a replacement string has a special meaning.
    return template.replace(META_BLOCK, () => headTags(page, siteUrl))
}

export function renderSitemap(pages: PageMeta[], siteUrl: string): string {
    const urls = pages.map(page => `  <url><loc>${escapeHtml(siteUrl + page.path)}</loc></url>`)
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}

export function renderRobots(siteUrl: string): string {
    return `User-agent: *\nDisallow: /checkout\nDisallow: /order/\n\nSitemap: ${siteUrl}/sitemap.xml\n`
}

// Vercel provides the production domain while building, so a custom domain is picked up by itself.
export function resolveSiteUrl(productionDomain: string | undefined): string {
    return `https://${productionDomain || 'anothe-rouge.vercel.app'}`
}
