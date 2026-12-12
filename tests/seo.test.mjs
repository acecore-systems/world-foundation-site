import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const validator = fileURLToPath(
	new URL('../scripts/validate-seo.mjs', import.meta.url),
);
const finalizer = fileURLToPath(new URL('../scripts/finalize-seo.mjs', import.meta.url));
const origin = 'https://world-foundation.acecore.net';

function validateFixture({
	canonical = `${origin}/`,
	robots = 'index, follow',
	alternate,
	sitemapOrigin = origin,
	advertiseSitemap = true,
	branch = 'preview',
	links = '',
	finalize = false,
} = {}) {
	const directory = mkdtempSync(path.join(tmpdir(), 'world-foundation-seo-'));
	const dist = path.join(directory, 'dist');
	try {
		mkdirSync(dist);
		mkdirSync(path.join(dist, 'en'));
		writeFileSync(path.join(dist, 'en/index.html'), `<link rel="canonical" href="${origin}/en/">`);
		writeFileSync(
			path.join(dist, 'sitemap-index.xml'),
			`<sitemapindex><sitemap><loc>${sitemapOrigin}/sitemap-0.xml</loc></sitemap></sitemapindex>`,
		);
		writeFileSync(
			path.join(dist, 'sitemap-0.xml'),
			`<urlset><url><loc>${origin}/</loc></url><url><loc>${origin}/en/</loc></url></urlset>`,
		);
		writeFileSync(
			path.join(dist, 'index.html'),
			`<html><head><link rel="canonical" href="${canonical}"><meta name="robots" content="${robots}">${alternate ? `<link rel="alternate" hreflang="en" href="${alternate}">` : ''}</head><body>Published design documentation${links}</body></html>`,
		);
		writeFileSync(
			path.join(dist, 'robots.txt'),
			`User-agent: *\nAllow: /\n${advertiseSitemap ? `Sitemap: ${origin}/sitemap-index.xml\n` : ''}`,
		);
		const options = {
			cwd: directory,
			encoding: 'utf8',
			env: { ...process.env, CF_PAGES: '1', CF_PAGES_BRANCH: branch },
		};
		if (finalize) {
			mkdirSync(path.join(directory, '.vectorize'));
			writeFileSync(path.join(directory, '.vectorize/content-manifest.json'), '{"routes":[]}');
			const result = spawnSync(process.execPath, [finalizer], options);
			if (result.status !== 0) return result;
		}
		return {
			...spawnSync(process.execPath, [validator], options),
			html: readFileSync(path.join(dist, 'index.html'), 'utf8'),
		};
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

test('canonical public page and sitemap discovery pass', () => {
	const result = validateFixture();
	assert.equal(result.status, 0, result.stderr);
});

test('pages.dev canonical regression fails the build', () => {
	const result = validateFixture({
		canonical: 'https://world-foundation-site.pages.dev/',
	});
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /Canonical does not match sitemap URL/);
});

test('pages.dev sitemap origin regression fails the build', () => {
	const result = validateFixture({
		sitemapOrigin: 'https://world-foundation-site.pages.dev',
	});
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /Unexpected sitemap origin/);
});

test('public sitemap cannot advertise a noindex page', () => {
	const result = validateFixture({ robots: 'noindex, follow' });
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /Sitemap page excludes indexing/);
});

test('language alternate cannot advertise an excluded fallback', () => {
	const result = validateFixture({ alternate: `${origin}/en/fallback/` });
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /Hreflang points outside the public sitemap/);
});

test('missing robots.txt sitemap declaration fails the build', () => {
	const result = validateFixture({ advertiseSitemap: false });
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /robots.txt does not advertise/);
});

test('production rewrites public links only and preserves Astro markup', () => {
	const links = '<a href="/en?x=1&amp;y=2#part">English</a><a href="./">Home</a>';
	const unchanged = '<a href="/en/fallback/">Fallback</a><a href="#local">Local</a>' +
		'<a href="?q=1">Query</a><a href="/logo.svg">Logo</a><a href="https://example.org/">External</a>' +
		'<script>const html = \'<a href="/">\';</script>';
	const result = validateFixture({ branch: 'main', links: links + unchanged, finalize: true });
	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.html.includes(
		`<a href="${origin}/en/?x=1&amp;y=2#part">English</a><a href="${origin}/">Home</a>` + unchanged,
	));
});

test('preview keeps links on the preview domain', () => {
	const links = '<a href="/en/">English</a>';
	const result = validateFixture({ branch: 'feature', links, finalize: true });
	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.html.includes(links));
});

test('production validator detects skipped normalization', () => {
	const result = validateFixture({ branch: 'main', links: '<a href="/">Home</a>' });
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /Non-canonical production link/);
});

test('legacy host links fail validation even in preview', () => {
	const result = validateFixture({ links: '<a href="//world-foundation-site.pages.dev/">Home</a>' });
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /Link to legacy Pages host/);
});
