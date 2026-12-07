/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { handler, json, readJson } from '../_shared/http.ts';
import { requireAdministrator } from '../_shared/adminAuth.ts';
import { normalizeDomain } from '../_shared/domainRules.ts';

/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request => handler(request, async req => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const { db } = await requireAdministrator(req);
  const body = await readJson(req);
  if (typeof body.domain !== 'string' || body.domain.length > 2048) return json({ error: 'A valid domain is required.' }, 400);
  if (typeof body.category !== 'string' || body.category.trim().length < 1 || body.category.trim().length > 100) return json({ error: 'Choose a valid category.' }, 400);
  if (typeof body.confidence !== 'number' || !Number.isFinite(body.confidence) || body.confidence < 0 || body.confidence > 1) return json({ error: 'Confidence must be between 0 and 1.' }, 400);

  let domain: string;
  try { domain = normalizeDomain(body.domain); }
  catch { return json({ error: 'Enter a valid domain name.' }, 400); }

  const category = body.category.trim();
  const { data: knownCategory, error: categoryError } = await db.from('categories').select('name').eq('name', category).maybeSingle();
  if (categoryError) return json({ error: 'Category could not be checked.' }, 503);
  if (!knownCategory) return json({ error: 'That category does not exist.' }, 400);

  const { data: existing, error: existingError } = await db.from('websites').select('id,review_status').eq('domain', domain).maybeSingle();
  if (existingError) return json({ error: 'Existing classification could not be checked.' }, 503);
  if (existing?.review_status === 'verified') return json({ error: 'This domain already has a verified classification. Review or reject that record before replacing it.' }, 409);

  const now = new Date().toISOString();
  const values = {
    domain,
    classification: category,
    confidence: body.confidence,
    source: 'administrator',
    review_status: 'pending',
    verified_at: null,
    last_checked_at: now,
  };
  const { data: website, error } = existing
    ? await db.from('websites').update(values).eq('id', existing.id).neq('review_status', 'verified').select('id').maybeSingle()
    : await db.from('websites').insert(values).select('id').maybeSingle();
  if (error) return json({ error: 'Manual classification could not be saved.' }, 503);
  if (!website) return json({ error: 'The classification changed while you were editing it. Refresh the page and review the current record.' }, 409);

  const { error: auditError } = await db.from('activity_logs').insert({
    event_type: 'manual_classification',
    domain,
    action_taken: 'pending',
    classification_result: category,
  });
  if (auditError) console.error('Manual classification audit event could not be recorded.');
  return json({ websiteId: website.id, domain, category, confidence: body.confidence, reviewStatus: 'pending' });
}));
