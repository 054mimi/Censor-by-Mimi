/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { requireAdministrator } from '../_shared/adminAuth.ts';
import { handler, json, readJson } from '../_shared/http.ts';
import { normalizeDomain } from '../_shared/domainRules.ts';

/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request => handler(request, async req => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const { db } = await requireAdministrator(req);
  const body = await readJson(req, 1_048_576);
  if (typeof body.source !== 'string' || body.source.trim().length < 1 || body.source.trim().length > 120 || /[\u0000-\u001f]/.test(body.source)) {
    return json({ error: 'Feed source must be 1 to 120 printable characters.' }, 400);
  }
  if (typeof body.trusted !== 'boolean') return json({ error: 'Choose whether this catalog feed is trusted.' }, 400);
  if (!Array.isArray(body.records) || body.records.length < 1 || body.records.length > 500) {
    return json({ error: 'Import between 1 and 500 feed records at a time.' }, 400);
  }

  const records: { domain: string; category: string; confidence: number }[] = [];
  const seen = new Set<string>();
  for (const row of body.records) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return json({ error: 'Each feed record must be an object.' }, 400);
    const item = row as Record<string, unknown>;
    if (typeof item.domain !== 'string' || item.domain.length > 2048 || typeof item.category !== 'string' ||
        item.category.trim().length < 1 || item.category.trim().length > 100 || typeof item.confidence !== 'number' ||
        !Number.isFinite(item.confidence) || item.confidence < 0 || item.confidence > 1) {
      return json({ error: 'Each record needs a domain, category, and confidence from 0 to 1.' }, 400);
    }
    let domain: string;
    try { domain = normalizeDomain(item.domain); }
    catch { return json({ error: 'Feed contains an invalid domain.' }, 400); }
    if (seen.has(domain)) return json({ error: `Feed contains duplicate domain ${domain}.` }, 400);
    seen.add(domain);
    records.push({ domain, category: item.category.trim(), confidence: item.confidence });
  }

  const categories = [...new Set(records.map(record => record.category))];
  const { data: knownCategories, error: categoryError } = await db.from('categories').select('name').in('name', categories);
  if (categoryError) return json({ error: 'Feed categories could not be checked.' }, 503);
  const known = new Set((knownCategories ?? []).map((item: { name: string }) => item.name));
  if (categories.some(category => !known.has(category))) return json({ error: 'Feed contains a category that is not configured.' }, 400);

  const { data, error } = await db.rpc('import_classification_feed', {
    p_records: records,
    p_source: body.source.trim(),
    p_trusted: body.trusted,
  });
  if (error) {
    console.error('Classification feed import failed:', error.message);
    return json({ error: 'Classification feed could not be imported.' }, 503);
  }
  return json(data);
}));
