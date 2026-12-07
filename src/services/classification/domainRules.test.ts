/* Censor by Mimi source guide: Dashboard service boundary that connects UI features to Supabase-backed application operations. */
import { describe, expect, it } from 'vitest';
import { evaluateDomain, normalizeDomain, protectionStateDecision } from '../../../supabase/functions/_shared/domainRules';

describe('normalizeDomain',()=>{
  it('normalizes case, URLs, ports, and trailing dots',()=>{
    expect(normalizeDomain(' HTTPS://ExAmPle.COM:443/path?q=1 ')).toBe('example.com');
    expect(normalizeDomain('example.org.')).toBe('example.org');
  });
  it('rejects empty, malformed, local, and IP inputs',()=>{
    for(const value of ['', 'localhost', '127.0.0.1', 'not a domain', 'a..example.com']) expect(()=>normalizeDomain(value)).toThrow();
  });
});

describe('evaluateDomain',()=>{
  const base={domain:'example.com',threshold:.8,unknownBehavior:'block' as const,categoryRules:{Adult:'block' as const}};
  it('gives explicit administrator overrides priority',()=>{
    expect(evaluateDomain({...base,override:'allow',classification:{category:'Adult',confidence:.99,source:'db',verified:true}}).decision).toBe('allow');
  });
  it('allows traffic only when explicitly paused and fails closed while unconfigured',()=>{
    expect(protectionStateDecision('example.com',false)).toMatchObject({decision:'allow',reason:'protection_paused',source:'administrator'});
    expect(protectionStateDecision('example.com',null)).toMatchObject({decision:'pending',reason:'protection_not_configured'});
    expect(protectionStateDecision('example.com',true)).toBeNull();
  });
  it('uses only verified classifications above the threshold',()=>{
    expect(evaluateDomain({...base,classification:{category:'Adult',confidence:.9,source:'catalog',verified:true}})).toMatchObject({decision:'block',source:'catalog'});
    expect(evaluateDomain({...base,classification:{category:'Adult',confidence:.99,source:'catalog',verified:false}}).decision).toBe('block');
    expect(evaluateDomain({...base,classification:{category:'Adult',confidence:.7,source:'catalog',verified:true}}).decision).toBe('block');
  });
  it('applies each configurable unknown-domain behavior',()=>{
    expect(evaluateDomain({...base,unknownBehavior:'allow'}).decision).toBe('allow');
    expect(evaluateDomain({...base,unknownBehavior:'block'}).decision).toBe('block');
    expect(evaluateDomain({...base,unknownBehavior:'temporary_allow'}).decision).toBe('pending');
    const now=new Date('2026-12-06T00:00:00.000Z');
    expect(evaluateDomain({...base,unknownBehavior:'temporary_allow',temporaryMinutes:90},now).expiresAt).toBe('2026-12-06T01:30:00.000Z');
    const later=new Date('2026-12-06T00:45:00.000Z');
    expect(evaluateDomain({...base,unknownBehavior:'temporary_allow',temporaryMinutes:90},later).expiresAt).toBe('2026-12-06T02:15:00.000Z');
    expect(evaluateDomain({...base,unknownBehavior:'temporary_allow',temporaryMinutes:90,temporaryLease:{expiresAt:'2026-12-06T01:30:00.000Z',allowed:false}},later)).toMatchObject({decision:'block',reason:'temporary_allow_expired'});
    expect(evaluateDomain({...base,unknownBehavior:'temporary_allow',temporaryMinutes:90,temporaryLease:{expiresAt:'2026-12-06T02:15:00.000Z',allowed:true}},later).expiresAt).toBe('2026-12-06T02:15:00.000Z');
  });
});
