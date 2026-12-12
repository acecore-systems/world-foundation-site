import assert from 'node:assert/strict';
import { glob, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
import { production, rewritePublishedLinks, siteOrigin } from './seo-links.mjs';

const manifest = JSON.parse(await readFile('.vectorize/content-manifest.json', 'utf8'));
const fallbackPaths = new Set(
	manifest.routes.filter((route) => route.canonicalPath).map((route) => route.url),
);
const sitemapFile = 'dist/sitemap-0.xml';
const sitemap = await readFile(sitemapFile, 'utf8');
const removedPaths = new Set();
const updated = sitemap.replace(/<url>.*?<\/url>/gs, (entry) => {
	const location = entry.match(/<loc>(.*?)<\/loc>/)?.[1];
	assert.ok(location, 'Sitemap entry has no <loc>');
	const path = new URL(location).pathname;
	if (fallbackPaths.has(path)) {
		removedPaths.add(path);
		return '';
	}

	return entry.replace(/<xhtml:link\b[^>]*\/>/g, (alternate) => {
		const href = alternate.match(/\bhref="([^"]+)"/)?.[1];
		return href && fallbackPaths.has(new URL(href).pathname) ? '' : alternate;
	});
});

assert.equal(removedPaths.size, fallbackPaths.size, 'Untranslated English routes missing from sitemap');
assert.ok(![...fallbackPaths].some((path) => updated.includes(new URL(path, siteOrigin).href)));
await writeFile(sitemapFile, updated);
console.log(`Removed ${removedPaths.size} untranslated English URLs from the sitemap`);

if (production) {
	const sitemapXml = load(updated, { xml: true });
	const publicUrls = new Set(sitemapXml('url > loc').map((_, el) => sitemapXml(el).text()).get());
	for await (const file of glob('**/index.html', { cwd: 'dist' })) {
		const pageUrl = new URL(path.dirname(file).split(path.sep).join('/') + '/', siteOrigin);
		const filename = path.join('dist', file);
		const html = await readFile(filename, 'utf8');
		const rewritten = rewritePublishedLinks(html, pageUrl, publicUrls);
		if (rewritten !== html) await writeFile(filename, rewritten);
	}
}
