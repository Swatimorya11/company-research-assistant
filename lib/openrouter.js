import fetch from 'node-fetch';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

export const DEFAULT_MODELS = [
  'openai/gpt-4o-mini',
  'anthropic/claude-3.5-sonnet',
  'google/gemini-flash-1.5',
  'meta-llama/llama-3.1-70b-instruct',
  'mistralai/mistral-large',
];

/**
 * Calls OpenRouter's chat completions endpoint and asks the model to return
 * strict JSON (no markdown fences, no preamble) describing the company.
 *
 * @param {object} params
 * @param {string} params.model  OpenRouter model id, e.g. "openai/gpt-4o-mini"
 * @param {string} params.apiKey
 * @param {string} params.companyName
 * @param {string} params.website
 * @param {Array<{url:string,type:string,title:string,text:string}>} params.crawledPages
 * @param {object} params.searchContext  raw/condensed Serper results (contact + competitor hints)
 */
export async function generateCompanyInsights({
  model,
  apiKey,
  companyName,
  website,
  crawledPages,
  searchContext,
}) {
  if (!apiKey) throw new Error('Missing OpenRouter API key.');

  const crawlSummary = crawledPages
    .map((p) => `--- PAGE (${p.type}): ${p.url} ---\nTitle: ${p.title}\n${p.text}`)
    .join('\n\n')
    .slice(0, 18000); // keep within reasonable context size across models

  const systemPrompt = `You are a meticulous B2B company research analyst. You will be given raw crawled website text and web search snippets about a company. Respond with STRICT JSON ONLY — no markdown code fences, no commentary before or after. If information is not available, use null or an empty array rather than guessing.

JSON shape:
{
  "companyName": string,
  "website": string,
  "phone": string | null,
  "address": string | null,
  "summary": string,               // 2-4 sentence company overview
  "productsServices": string[],    // concise bullet-style items
  "painPoints": string[],          // AI-inferred challenges this company likely faces, based on its market/positioning
  "competitors": [
    { "name": string, "website": string | null, "reason": string }
  ]
}`;

  const userPrompt = `COMPANY NAME: ${companyName}
WEBSITE: ${website}

=== CRAWLED WEBSITE CONTENT ===
${crawlSummary || '(no content could be crawled)'}

=== WEB SEARCH CONTEXT (contact info, general mentions) ===
${JSON.stringify(searchContext).slice(0, 4000)}

Using the above, produce the JSON object described in the system prompt. Identify 3-5 real, named competitors operating in the same country and industry with similar products/services, each with a one-line reason. Ground every field in the provided content; do not fabricate a phone number or address if none appears above.`;

  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      'X-Title': 'Company Research Assistant',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`OpenRouter request failed (${res.status}): ${text || res.statusText}`);
  }

  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content ?? '';
  const cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error('The AI model did not return valid JSON. Try a different model.');
  }
}
