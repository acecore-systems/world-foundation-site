import assert from 'node:assert/strict';
import { load } from 'cheerio';

export const siteOrigin = 'https://world-foundation.acecore.net';
export const production = process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH === 'main';

// Only rewrite links to published pages. Keep assets, untranslated routes,
// local fragments and query-only navigation on the current host.
export function publishedHref(href, pageUrl, publicUrls) {
	if (!href || /^[#?]/.test(href)) return href;
	const target = URL.parse(href, pageUrl);
	if (!target) return href;
	assert.notEqual(
		target.hostname,
		'world-foundation-site.pages.dev',
		`Link to legacy Pages host: ${pageUrl} -> ${href}`,
	);
	if (target.origin !== siteOrigin) return href;
	if (!target.pathname.endsWith('/')) target.pathname += '/';
	return publicUrls.has(target.origin + target.pathname) ? target.href : href;
}

export function rewritePublishedLinks(html, pageUrl, publicUrls) {
	// Patch only the href tokens. Serializing the entire DOM can change
	// Astro's inline scripts, SVG markup and whitespace.
	const page = load(html, { sourceCodeLocationInfo: true });
	const edits = [];
	page('a[href]').each((_, anchor) => {
		const href = page(anchor).attr('href');
		const next = publishedHref(href, pageUrl, publicUrls);
		if (next !== href) {
			const { startOffset, endOffset } = anchor.sourceCodeLocation.attrs.href;
			edits.push({ startOffset, endOffset, next });
		}
	});
	edits.sort((a, b) => b.startOffset - a.startOffset);
	for (const { startOffset, endOffset, next } of edits) {
		const escaped = next.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
		html = html.slice(0, startOffset) + `href="${escaped}"` + html.slice(endOffset);
	}
	return html;
}
