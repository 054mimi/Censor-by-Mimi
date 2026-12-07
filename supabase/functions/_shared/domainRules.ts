/* Censor by Mimi source guide: Shared Edge Function helper; endpoint handlers import this module to keep authorization and decisions consistent. */
export type DomainDecision = 'allow' | 'block' | 'temporary_allow' | 'pending';
export type UnknownBehavior = 'allow' | 'block' | 'temporary_allow';

/** Shared domain normalization and policy evaluation used by Edge Functions and the dashboard. */
export function normalizeDomain(input: string): string {
  const raw = input.trim();
  if (!raw || raw.length > 2048) throw new Error('Enter a domain name.');
  let host: string;
  try { host = new URL(raw.includes('://') ? raw : `https://${raw}`).hostname; }
  catch { throw new Error('Enter a valid domain name.'); }
  host = host.toLowerCase().replace(/\.$/, '');
  if (host.length > 253 || !host.includes('.') || host === 'localhost' || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) throw new Error('Enter a public domain name.');
  const labels = host.split('.');
  if (labels.some(label => !label || label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))) throw new Error('Enter a valid domain name.');
  return host;
}

export interface ClassificationRecord { category:string; confidence:number; source:string; verified:boolean }
export interface EvaluationInput {
  domain:string;
  override?:'allow'|'block'|null;
  classification?:ClassificationRecord|null;
  threshold:number;
  unknownBehavior:UnknownBehavior;
  categoryRules:Record<string,DomainDecision>;
  temporaryMinutes?:number|null;
  temporaryLease?:{expiresAt:string;allowed:boolean};
}
export interface EvaluationResult { domain:string; decision:DomainDecision; reason:string; source:string|null; expiresAt?:string }

/** Explicit pause allows traffic; an unset control fails closed until an administrator enables protection. */
export function protectionStateDecision(rawDomain:string,enabled:boolean|null):EvaluationResult|null {
  if(enabled===true)return null;
  return {domain:normalizeDomain(rawDomain),decision:enabled===false?'allow':'pending',reason:enabled===false?'protection_paused':'protection_not_configured',source:enabled===false?'administrator':null};
}

export function evaluateDomain(input:EvaluationInput,now=new Date()):EvaluationResult {
  const domain=normalizeDomain(input.domain);
  if(input.override)return {domain,decision:input.override,reason:'administrator_override',source:'administrator'};
  const classification=input.classification;
  if(classification?.verified&&classification.confidence>=input.threshold){
    return {domain,decision:input.categoryRules[classification.category]??'pending',reason:'verified_classification',source:classification.source};
  }
  if(input.unknownBehavior==='allow')return {domain,decision:'allow',reason:'unknown_policy',source:null};
  if(input.unknownBehavior==='temporary_allow'){
    if(!input.temporaryMinutes||input.temporaryMinutes<1||input.temporaryMinutes>1440)return {domain,decision:'pending',reason:'temporary_duration_not_configured',source:null};
    if(input.temporaryLease&&!input.temporaryLease.allowed)return {domain,decision:'block',reason:'temporary_allow_expired',source:null,expiresAt:input.temporaryLease.expiresAt};
    if(input.temporaryLease)return {domain,decision:'temporary_allow',reason:'classification_pending',source:null,expiresAt:input.temporaryLease.expiresAt};
    return {domain,decision:'temporary_allow',reason:'classification_pending',source:null,expiresAt:new Date(now.getTime()+input.temporaryMinutes*60_000).toISOString()};
  }
  return {domain,decision:'block',reason:'unknown_policy',source:null};
}
