import fetch from 'node-fetch';

const SERPER_URL = 'https://google.serper.dev/search';

/**
 * Runs a single Google search via Serper.dev.
 * @param {string} query
 * @param {string} apiKey
 * @returns {Promise<object>} raw Serper response (organic results, knowledge graph, etc.)
 */
export async function serperSearch(query, apiKey) {
  if (!apiKey) throw new Error('Missing Serper.dev API key.');

  const res = await fetch(SERPER_URL, {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ q: query, num: 10 }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Serper.dev search failed (${res.status}): ${text || res.statusText}`);
  }

  return res.json();
}

/**
 * Tries to resolve a company name down to its official website using Serper.
 * Uses the knowledge graph link first, then falls back to the first organic
 * result that looks like a real company domain (skips social/wiki/marketplace
 * aggregators that commonly outrank small companies' own sites).
 */
export async function findOfficialWebsite(companyName, apiKey) {
  const data = await serperSearch(`${companyName} official website`, apiKey);

  if (data.knowledgeGraph && data.knowledgeGraph.website) {
    return data.knowledgeGraph.website;
  }

  const blockedHosts = [
    'wikipedia.org', 'linkedin.com', 'facebook.com', 'twitter.com', 'x.com',
    'instagram.com', 'youtube.com', 'crunchbase.com', 'glassdoor.com',
    'indeed.com', 'bloomberg.com', 'g2.com', 'trustpilot.com', 'reddit.com',
  ];

  const organic = data.organic || [];
  const candidate = organic.find((item) => {
    try {
      const host = new URL(item.link).hostname.replace(/^www\./, '');
      return !blockedHosts.some((blocked) => host.includes(blocked));
    } catch {
      return false;
    }
  });

  if (candidate) return candidate.link;
  if (organic[0]) return organic[0].link;

  throw new Error(`Could not find an official website for "${companyName}".`);
}

/**
 * Gathers general public information about a company (phone, address,
 * summary snippets) beyond what the website crawl surfaces.
 */
export async function searchCompanyInfo(companyName, apiKey) {
  const [general, contact] = await Promise.all([
    serperSearch(`${companyName} company overview products services`, apiKey),
    serperSearch(`${companyName} contact phone number address`, apiKey),
  ]);

  return { general, contact };
}

/**
 * Searches for competitors of a company within its industry/country.
 */
export async function searchCompetitors(companyName, industryHint, apiKey) {
  const query = industryHint
    ? `${companyName} competitors alternatives ${industryHint}`
    : `${companyName} competitors alternatives`;
  return serperSearch(query, apiKey);
}
