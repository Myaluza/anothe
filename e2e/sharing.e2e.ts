import { products } from '../src/data/products'
import { SHOP_NAME } from '../src/config'
import { expect, test } from './fixtures'

// Link previews and search engines read the HTML file without running the app,
// so these tests fetch the files directly instead of opening them in a browser.

function tag(html: string, property: string) {
    return html.match(new RegExp(`<meta property="${property}" content="([^"]*)"`))?.[1]
}

for (const product of products) {
    test(`${product.name}: a shared link has its own title and picture`, async ({ request }) => {
        const response = await request.get(`/product/${product.slug}`)
        expect(response.status()).toBe(200)
        const html = await response.text()
        expect(html).toContain(`<title>${product.name} · ${SHOP_NAME}</title>`)
        expect(tag(html, 'og:title')).toBe(product.name)

        // The address uses the live domain; check the same file in this build.
        const image = await request.get(new URL(tag(html, 'og:image')!).pathname)
        expect(image.status()).toBe(200)
        expect(image.headers()['content-type']).toBe('image/jpeg')
        // WhatsApp skips large pictures.
        expect((await image.body()).length).toBeLessThan(300_000)
    })
}

test('robots.txt points to a sitemap whose pages all exist', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text()
    const sitemapUrl = robots.match(/^Sitemap: (\S+)$/m)![1]
    const sitemap = await (await request.get(new URL(sitemapUrl).pathname)).text()
    const pages = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1])
    expect(pages).toHaveLength(products.length + 2)

    for (const page of pages) {
        const html = await (await request.get(new URL(page).pathname)).text()
        expect(html).toContain(`<link rel="canonical" href="${page}" />`)
    }
})

test('opening a product link directly still starts the shop', async ({ page }) => {
    await page.goto(`/product/${products[0].slug}`)
    await expect(page.getByRole('button', { name: 'Add to cart' })).toBeVisible()
    await expect(page).toHaveTitle(`${products[0].name} · ${SHOP_NAME}`)
})
