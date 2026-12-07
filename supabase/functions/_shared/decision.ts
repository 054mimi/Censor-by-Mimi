/* Censor by Mimi source guide: Shared Edge Function helper; endpoint handlers import this module to keep authorization and decisions consistent. */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { evaluateDomain, normalizeDomain, protectionStateDecision, type ClassificationRecord, type DomainDecision } from './domainRules.ts';
import { configuredProviders, type ProviderResult } from './providers.ts';

export async function decideDomain(db:SupabaseClient,rawDomain:string,deviceId:string|null=null){
  const domain=normalizeDomain(rawDomain);
  const {data:protectionSetting,error:protectionError}=await db.from('system_settings').select('setting_value').eq('setting_name','protection_enabled').maybeSingle();
  if(protectionError)throw new Error('Protection state lookup failed.');
  const settingValue=protectionSetting?.setting_value;
  const protectionEnabled=typeof settingValue==='boolean'?settingValue:null;
  const pausedDecision=protectionStateDecision(domain,protectionEnabled);
  if(pausedDecision){
    const result=pausedDecision;
    await recordDecision(db,domain,result.decision,result.reason,null,deviceId);
    return {...result,category:null,confidence:null,verified:false};
  }
  const {data:override,error:overrideError}=await db.from('domain_overrides').select('decision').eq('domain',domain).maybeSingle();
  if(overrideError)throw new Error('Domain override lookup failed.');
  if(override){await db.from('temporary_allow_leases').delete().eq('domain',domain);await recordDecision(db,domain,override.decision,'administrator_override',null,deviceId);return {domain,decision:override.decision as DomainDecision,category:null,confidence:null,source:'administrator',verified:true,reason:'administrator_override'};}

  const {data:policy,error:policyError}=await db.from('policies').select('*').eq('enabled',true).maybeSingle();
  if(policyError)throw new Error('Policy lookup failed.');
  if(!policy){await recordDecision(db,domain,'pending','policy_not_configured',null,deviceId);return {domain,decision:'pending' as const,category:null,confidence:null,source:null,verified:false,reason:'policy_not_configured'};}

  const {data:stored,error:storedError}=await db.from('websites').select('*').eq('domain',domain).maybeSingle();
  if(storedError)throw new Error('Classification lookup failed.');
  let record:ProviderResult|null=stored?.classification?{category:stored.classification,confidence:Number(stored.confidence??0),source:stored.source??'internal_database',verified:stored.review_status==='verified'}:null;
  if(!record||!record.verified){
    for(const provider of configuredProviders()){
      const result=await provider.classify(domain);
      if(result){record=result;break;}
    }
  }

  if(record&&!stored){
    const {error}=await db.from('websites').upsert({domain,classification:record.category,confidence:record.confidence,source:record.source,review_status:record.verified?'verified':'pending',verified_at:record.verified?new Date().toISOString():null,last_checked_at:new Date().toISOString()},{onConflict:'domain'});
    if(error)console.error('Classification cache write failed.');
  }else if(stored){
    const {error}=await db.from('websites').update({last_checked_at:new Date().toISOString()}).eq('id',stored.id);
    if(error)console.error('Classification timestamp update failed.');
  }

  const {data:categories,error:categoryError}=await db.from('categories').select('name,enabled,default_decision');
  if(categoryError)throw new Error('Category policy lookup failed.');
  const decisions:Record<string,DomainDecision>={};
  for(const category of categories??[]){decisions[category.name]=category.enabled?(policy.category_rules?.[category.name]??category.default_decision):'allow';}
  const classification:ClassificationRecord|null=record?{category:record.category,confidence:record.confidence,source:record.source,verified:record.verified}:null;
  const trusted=Boolean(record?.verified&&record.confidence>=Number(policy.confidence_threshold));
  let temporaryLease:{expiresAt:string;allowed:boolean}|undefined;
  if(policy.default_behavior==='temporary_allow'&&!trusted){
    const {data,error}=await db.rpc('refresh_temporary_allow_lease',{p_domain:domain,p_policy_id:policy.id,p_policy_updated_at:policy.updated_at,p_duration_minutes:policy.temporary_allow_minutes});
    if(error)throw new Error('Temporary allow lease could not be evaluated.');
    const lease=Array.isArray(data)?data[0]:data;
    if(!lease||typeof lease.expires_at!=='string'||typeof lease.allowed!=='boolean')throw new Error('Temporary allow lease response is invalid.');
    temporaryLease={expiresAt:lease.expires_at,allowed:lease.allowed};
  }else{
    await db.from('temporary_allow_leases').delete().eq('domain',domain);
  }
  const result=evaluateDomain({domain,classification,threshold:Number(policy.confidence_threshold),unknownBehavior:policy.default_behavior,categoryRules:decisions,temporaryMinutes:policy.temporary_allow_minutes,temporaryLease});
  await recordDecision(db,domain,result.decision,result.reason,record?.category??null,deviceId);
  return {...result,category:record?.category??null,confidence:record?.confidence??null,source:result.source,verified:Boolean(record?.verified)};
}

async function recordDecision(db:SupabaseClient,domain:string,decision:string,reason:string,classification:string|null=null,deviceId:string|null=null){
  const {error}=await db.from('activity_logs').insert({event_type:'domain_decision',domain,action_taken:decision,classification_result:(classification?`${classification}:${reason}`:reason).slice(0,120),device_id:deviceId});
  if(error)console.error('Activity event write failed.');
}
