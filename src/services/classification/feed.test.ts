/* Censor by Mimi source guide: Dashboard service boundary that connects UI features to Supabase-backed application operations. */
import { describe, expect, it } from 'vitest';
import { parseClassificationFeed } from './feed';

describe('parseClassificationFeed', () => {
  it('normalizes domain records and ignores blank lines and comments', () => {
    expect(parseClassificationFeed('# source: local\n\n{"domain":"EXAMPLE.com.","category":"Malware","confidence":0.98}\n'))
      .toEqual([{ domain: 'example.com', category: 'Malware', confidence: 0.98 }]);
  });
  it('rejects invalid lines, confidence and duplicate domains', () => {
    expect(() => parseClassificationFeed('{not json}')).toThrow(/line 1/);
    expect(() => parseClassificationFeed('{"domain":"bad.example","category":"Malware","confidence":2}')).toThrow(/confidence/);
    expect(() => parseClassificationFeed('{"domain":"x.example","category":"Malware","confidence":0.8}\n{"domain":"X.EXAMPLE.","category":"Malware","confidence":0.7}')).toThrow(/duplicate/);
  });
  it('rejects empty feeds and files over the record limit', () => {
    expect(() => parseClassificationFeed('# empty')).toThrow(/no records/);
    expect(() => parseClassificationFeed(Array.from({ length: 501 }, (_, i) => JSON.stringify({ domain: `d${i}.example`, category: 'Malware', confidence: 1 })).join('\n'))).toThrow(/500/);
  });
});
