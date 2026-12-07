/* Censor by Mimi source guide: Dashboard service boundary that connects UI features to Supabase-backed application operations. */
import { normalizeDomain } from '../../../supabase/functions/_shared/domainRules';

export interface ClassificationFeedRecord {
  domain: string;
  category: string;
  confidence: number;
}

/** Parse the documented JSON Lines catalog format and reject ambiguous or unsafe entries. */
export function parseClassificationFeed(text: string): ClassificationFeedRecord[] {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  if (!lines.length) throw new Error('The feed file contains no records.');
  if (lines.length > 500) throw new Error('Import up to 500 records per file.');
  const seen = new Set<string>();
  return lines.map((line, index) => {
    let value: unknown;
    try { value = JSON.parse(line); }
    catch { throw new Error(`Invalid JSON on feed line ${index + 1}.`); }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Feed line ${index + 1} must be an object.`);
    const row = value as Record<string, unknown>;
    if (typeof row.domain !== 'string' || typeof row.category !== 'string' || !row.category.trim() || row.category.trim().length > 100 ||
        typeof row.confidence !== 'number' || !Number.isFinite(row.confidence) || row.confidence < 0 || row.confidence > 1) {
      throw new Error(`Feed line ${index + 1} needs a domain, category, and confidence from 0 to 1.`);
    }
    let domain: string;
    try { domain = normalizeDomain(row.domain); }
    catch { throw new Error(`Feed line ${index + 1} has an invalid domain.`); }
    if (seen.has(domain)) throw new Error(`Feed has duplicate domain ${domain}.`);
    seen.add(domain);
    return { domain, category: row.category.trim(), confidence: row.confidence };
  });
}
