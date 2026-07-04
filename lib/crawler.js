import fetch from 'node-fetch';
import * as cheerio from 'cheerio';

const PRIORITY_KEYWORDS = [
  { key: 'home', patterns: ['^/$', '^/home'] },
  { key: 'about', patterns: ['about'] },
  { key: 'products', patterns: ['product'] },
  { key: 'services', patterns: ['service'] },
  { key: 'solutions', patterns: ['solution'] },
  { key: 'contact', patterns: ['contact'] },
  { key: 'pricing', patterns: ['pricing', 'plans'] },
];

const IGNORE_PATTERNS = [
  'login', 'signin', 'sign-in', 'signup', 'sign-up', 'register', 'account',
  'cart', 'checkout', 'privacy', 'terms', 'cookie', 'legal', '.pdf', '.jpg',
  '.png', '.svg', '.zip', '.mp4', 'mailto:', 'tel:', 'javascript:', '#',
];

const MAX_PAGES = 8;
const FETCH_TIMEOUT_MS = 20000;
// Some sites (Cloudflare, etc.) stall or block requests from an obvious bot
// user-agent. A realistic browser UA + standard headers avoids that in many
// cases, though sites with aggressive JS-challenge bot protection may still
// be uncrawlable — that's handled as a graceful fallback by the caller.
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const DEFAULT_HEADERS = {
  'User-Agent': USER_AGENT,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

function normalizeUrl(base, href) {
  try {
    const url = new URL(href, base);
    url.hash = '';
    return url.href.replace(/\/$/, '');
  } catch {
    return null;
  }
}

function isIgnored(url) {
  const lower = url.toLowerCase();
  return IGNORE_PATTERNS.some((p) => lower.includes(p));
}

function classify(pathname) {
  const lower = pathname.toLowerCase();
  for (const { key, patterns } of PRIORITY_KEYWORDS) {
    if (patterns.some((p) => new RegExp(p).test(lower))) return key;
  }
  return null;
}

async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: DEFAULT_HEADERS,
      signal: controller.signal,
      redirect: 'follow',
    });
    return res;
  } finally {
    clearTimeout(timeout);
  }
}

function extractText($) {
  $('script, style, noscript, svg, nav, footer').remove();
  const text = $('body').text().replace(/\s+/g, ' ').trim();
  return text.slice(0, 6000); // keep prompt sizes sane
}

/**
 * Crawls a company website starting from its homepage, discovering and
 * fetching a small set of high-value pages (about, products, services,
 * solutions, contact, pricing). Deduplicates URLs, skips logins/irrelevant
 * pages, and returns extracted text content per page.
 *
 * @param {string} startUrl
 * @param {(msg: string) => void} onProgress optional progress callback
 */
export async function crawlWebsite(startUrl, onProgress = () => {}) {
  const origin = new URL(startUrl).origin;
  const visited = new Set();
  const pages = [];

  onProgress(`Fetching homepage: ${startUrl}`);
  let homeRes;
  try {
    homeRes = await fetchWithTimeout(startUrl);
  } catch (err) {
    throw new Error(`Could not reach ${startUrl}: ${err.message}`);
  }
  if (!homeRes.ok) {
    throw new Error(`Homepage returned HTTP ${homeRes.status}`);
  }

  const homeHtml = await homeRes.text();
  const $home = cheerio.load(homeHtml);
  visited.add(startUrl);
  pages.push({
    url: startUrl,
    type: 'home',
    title: $home('title').first().text().trim(),
    text: extractText(cheerio.load(homeHtml)),
  });

  // Discover internal links from the homepage
  const candidates = new Map(); // type -> url
  $home('a[href]').each((_, el) => {
    const href = $home(el).attr('href');
    const abs = normalizeUrl(startUrl, href);
    if (!abs || isIgnored(abs)) return;
    if (!abs.startsWith(origin)) return; // internal links only
    if (visited.has(abs)) return;

    const type = classify(new URL(abs).pathname);
    if (type && type !== 'home' && !candidates.has(type)) {
      candidates.set(type, abs);
    }
  });

  onProgress(`Discovered ${candidates.size} relevant page(s): ${[...candidates.keys()].join(', ') || 'none'}`);

  for (const [type, url] of candidates) {
    if (pages.length >= MAX_PAGES) break;
    if (visited.has(url)) continue;
    visited.add(url);
    try {
      onProgress(`Crawling ${type}: ${url}`);
      const res = await fetchWithTimeout(url);
      if (!res.ok) {
        onProgress(`Skipped ${url} (HTTP ${res.status})`);
        continue;
      }
      const html = await res.text();
      const $page = cheerio.load(html);
      pages.push({
        url,
        type,
        title: $page('title').first().text().trim(),
        text: extractText($page),
      });
    } catch (err) {
      onProgress(`Skipped ${url} (${err.message})`);
    }
  }

  return pages;
}
