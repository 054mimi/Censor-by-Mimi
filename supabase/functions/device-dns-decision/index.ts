/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { requireDevice } from '../_shared/adminAuth.ts';
import { handler,json,readJson } from '../_shared/http.ts';
import { decideDomain } from '../_shared/decision.ts';
import { normalizeDomain } from '../_shared/domainRules.ts';
/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  const {db,device}=await requireDevice(req);const body=await readJson(req);
  if(typeof body.domain!=='string'||body.domain.length>2048)return json({error:'A valid domain value is required.'},400);
  let domain:string;try{domain=normalizeDomain(body.domain);}catch{return json({error:'Invalid domain.'},400);}
  try{return json(await decideDomain(db,domain,device.id));}catch(error){console.error('Device DNS decision failed:',error instanceof Error?error.message:'unknown');return json({error:'Policy decision unavailable.'},503);}
}));
