import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import type { Plugin } from 'vite'
import { products } from '../src/data/products.ts'
import { SHARE_IMAGE, renderPage, renderRobots, renderSitemap, resolveSiteUrl, shareImagePath, sitePages } from './pageMeta.ts'

const CREAM = '#faf6ee'

async function write(file: string, content: string | Buffer) {
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, content)
}

// Fits the whole picture into the preview shape on the shop's cream background.
// JPEG, because WhatsApp doesn't show SVG previews.
function shareImage(source: string | Buffer): Promise<Buffer> {
    return sharp(source)
        .rotate() // phone photos store their rotation separately
        .resize({ ...SHARE_IMAGE, fit: 'contain', background: CREAM })
        .flatten({ background: CREAM })
        .jpeg({ quality: 80, mozjpeg: true })
        .toBuffer()
}

// After the build, writes what link previews and search engines need into dist/:
// an HTML file per page, a preview image per product, sitemap.xml and robots.txt.
// The app itself is the same on every page; only the tags in <head> differ.
export function staticPages(): Plugin {
    let publicDir = ''
    let outDir = ''
    let isBuild = false
    return {
        name: 'anothe:static-pages',
        // `npm run preview` would answer /product/cream with the general index.html. Vercel serves
        // the page's own file, so do the same here and the browser tests see what visitors get.
        configurePreviewServer(server) {
            const paths = new Set(sitePages(products, '').map(page => page.path))
            server.middlewares.use((req, _res, next) => {
                const [pathname, query] = (req.url ?? '/').split('?')
                if (pathname !== '/' && paths.has(pathname)) {
                    req.url = `${pathname}/index.html${query === undefined ? '' : `?${query}`}`
                }
                next()
            })
        },
        configResolved(config) {
            isBuild = config.command === 'build'
            publicDir = config.publicDir
            outDir = path.resolve(config.root, config.build.outDir)
        },
        async closeBundle(error?: Error) {
            if (!isBuild || error) return // the build already failed; keep its own message
            const siteUrl = resolveSiteUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL)
            const pages = sitePages(products, siteUrl)
            const template = await readFile(path.join(outDir, 'index.html'), 'utf8')

            await Promise.all([
                ...pages.map(page => write(path.join(outDir, page.path, 'index.html'), renderPage(template, page, siteUrl))),
                ...products.map(async product => {
                    const source = path.join(publicDir, product.image)
                    if (!existsSync(source)) {
                        throw new Error(`Product "${product.name}": image not found at public${product.image}`)
                    }
                    await write(path.join(outDir, shareImagePath(product)), await shareImage(source))
                }),
                write(path.join(outDir, 'images/share/shop.jpg'), await shareImage(path.join(publicDir, 'favicon.svg'))),
                write(path.join(outDir, 'sitemap.xml'), renderSitemap(pages, siteUrl)),
                write(path.join(outDir, 'robots.txt'), renderRobots(siteUrl)),
            ])
        },
    }
}
