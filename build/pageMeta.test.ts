import { describe, expect, it } from 'vitest'
import type { Product } from '../src/types/product.ts'
import { renderPage, renderRobots, renderSitemap, resolveSiteUrl, sitePages } from './pageMeta.ts'

const SITE = 'https://shop.example'
const TEMPLATE = '<head><!-- page-meta --><title>General</title><!-- /page-meta --><script src="/app.js"></script></head>'

const balm: Product = {
    id: '9',
    slug: 'lip-balm',
    name: 'Lip "Glow" Balm',
    category: 'skincare',
    image: '/images/balm.jpg',
    description: 'Soft & shiny </script> for $& lips',
    variants: [
        { id: 's', label: 'Small', price: 5000, inStock: false },
        { id: 'l', label: 'Large', price: 8550, inStock: true },
    ],
}

function productHtml(product: Product) {
    const page = sitePages([product], SITE).find(p => p.path === `/product/${product.slug}`)!
    return renderPage(TEMPLATE, page, SITE)
}

function structuredData(html: string) {
    return JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1])
}

describe('product pages', () => {
    it('replaces the general tags and keeps the rest of the page', () => {
        const html = productHtml(balm)
        expect(html).toContain('<title>Lip &quot;Glow&quot; Balm · Anothe</title>')
        expect(html).not.toContain('General')
        expect(html).toContain('<script src="/app.js"></script>')
    })

    it('gives link previews full addresses for the page and its image', () => {
        const html = productHtml(balm)
        expect(html).toContain('<meta property="og:url" content="https://shop.example/product/lip-balm" />')
        expect(html).toContain('<meta property="og:image" content="https://shop.example/images/share/lip-balm.jpg" />')
        expect(html).toContain('<link rel="canonical" href="https://shop.example/product/lip-balm" />')
    })

    it('starts the description with the lowest price', () => {
        expect(productHtml(balm)).toMatch(/og:description" content="From R\s50,00 · Soft/)
        const single = { ...balm, variants: [balm.variants[1]] }
        expect(productHtml(single)).toMatch(/og:description" content="R\s85,50 · Soft/)
    })

    it('says when a product is sold out', () => {
        const soldOut = { ...balm, variants: [balm.variants[0]] }
        expect(productHtml(soldOut)).toMatch(/og:description" content="Sold out · R\s50,00/)
    })

    it('lists each option with its price in rand and stock for search engines', () => {
        const { offers } = structuredData(productHtml(balm))
        expect(offers).toMatchObject([
            { name: 'Small', price: '50.00', priceCurrency: 'ZAR', availability: 'https://schema.org/OutOfStock' },
            { name: 'Large', price: '85.50', priceCurrency: 'ZAR', availability: 'https://schema.org/InStock' },
        ])
    })

    it('keeps special characters in the text from breaking the page', () => {
        const html = productHtml(balm)
        expect(html).toContain('Soft &amp; shiny &lt;/script&gt; for $&amp; lips')
        expect(structuredData(html).description).toBe(balm.description)
    })
})

it('fails clearly if index.html loses its page-meta block', () => {
    expect(() => renderPage('<head></head>', sitePages([], SITE)[0], SITE)).toThrow(/page-meta/)
})

it('lists the shop, About and every product in the sitemap, but not the checkout', () => {
    const xml = renderSitemap(sitePages([balm], SITE), SITE)
    const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1])
    expect(urls).toEqual(['https://shop.example/', 'https://shop.example/about', 'https://shop.example/product/lip-balm'])
})

it('points robots.txt at the sitemap', () => {
    expect(renderRobots(SITE)).toContain('Sitemap: https://shop.example/sitemap.xml')
})

it('uses the production domain when Vercel provides one', () => {
    expect(resolveSiteUrl('anothe.co.za')).toBe('https://anothe.co.za')
    expect(resolveSiteUrl(undefined)).toBe('https://anothe-rouge.vercel.app')
})
