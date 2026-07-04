import { findOfficialWebsite, searchCompanyInfo, searchCompetitors } from '../../lib/serper';
import { crawlWebsite } from '../../lib/crawler';
import { generateCompanyInsights } from '../../lib/openrouter';

export const config = {
  api: {
    responseLimit: '8mb',
  },
};

function isUrl(input) {
  try {
    const url = new URL(input.startsWith('http') ? input : `https://${input}`);
    return !!url.hostname.includes('.');
  } catch {
    return false;
  }
}

function normalizeToUrl(input) {
  return input.startsWith('http') ? input : `https://${input}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { input, model, serperApiKey, openrouterApiKey } = req.body || {};

  if (!input || !input.trim()) {
    return res.status(400).json({ error: 'Please provide a company name or website URL.' });
  }

  const serperKey = serperApiKey || process.env.SERPER_API_KEY;
  const openrouterKey = openrouterApiKey || process.env.OPENROUTER_API_KEY;

  if (!serperKey) return res.status(400).json({ error: 'Missing Serper.dev API key.' });
  if (!openrouterKey) return res.status(400).json({ error: 'Missing OpenRouter API key.' });

  // Stream progress lines back as newline-delimited JSON so the chat UI can
  // show live status updates while the pipeline runs.
  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });

  const send = (event) => res.write(JSON.stringify(event) + '\n');
  const progress = (message) => send({ type: 'progress', message });

  try {
    const trimmedInput = input.trim();
    let website;
    let companyName;

    if (isUrl(trimmedInput)) {
      website = normalizeToUrl(trimmedInput);
      companyName = new URL(website).hostname.replace(/^www\./, '').split('.')[0];
      progress(`Input recognized as a URL: ${website}`);
    } else {
      companyName = trimmedInput;
      progress(`Searching Serper.dev for "${companyName}"'s official website...`);
      website = await findOfficialWebsite(companyName, serperKey);
      progress(`Official website found: ${website}`);
    }

    progress(`Crawling ${website} ...`);
    let crawledPages = [];
    try {
      crawledPages = await crawlWebsite(website, progress);
      progress(`Crawled ${crawledPages.length} page(s).`);
    } catch (crawlErr) {
      progress(`Crawling failed (${crawlErr.message}). Continuing with search-based data only.`);
    }

    progress('Gathering additional public information via Serper.dev...');
    const searchContext = await searchCompanyInfo(companyName, serperKey);

    progress('Searching for competitors...');
    const competitorSearch = await searchCompetitors(companyName, null, serperKey);

    progress(`Sending data to OpenRouter (${model || 'default model'}) for analysis...`);
    const insights = await generateCompanyInsights({
      model: model || 'openai/gpt-4o-mini',
      apiKey: openrouterKey,
      companyName,
      website,
      crawledPages,
      searchContext: { ...searchContext, competitorSearch },
    });

    progress('Analysis complete.');
    send({ type: 'result', data: insights });
    res.end();
  } catch (err) {
    send({ type: 'error', message: err.message || 'Something went wrong.' });
    res.end();
  }
}
