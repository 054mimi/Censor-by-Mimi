/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { serviceClient } from '../_shared/adminAuth.ts';
import { constantTimeEqual,handler,json,readJson } from '../_shared/http.ts';
import { normalizeDomain } from '../_shared/domainRules.ts';
import { decideDomain } from '../_shared/decision.ts';

/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  const expected=Deno.env.get('DNS_SERVICE_TOKEN');const provided=req.headers.get('x-dns-service-token');
  if(!expected||!provided||expected.length<32||!constantTimeEqual(provided,expected))return json({error:'DNS service authentication failed.'},401);
  if(req.method==='GET'){
    const {error}=await serviceClient().from('policies').select('id').limit(1);
    if(error)return json({status:'unhealthy',detail:'Policy database unavailable.'},503);
    return json({status:'healthy'});
  }
  if(req.method!=='POST')return json({error:'Method not allowed.'},405);
  const body=await readJson(req);if(typeof body.domain!=='string'||body.domain.length>2048)return json({error:'A valid domain value is required.'},400);
  let domain:string;try{domain=normalizeDomain(body.domain);}catch{return json({error:'Invalid domain.'},400);}
  try{return json(await decideDomain(serviceClient(),domain));}catch(error){console.error('DNS policy decision failed:',error instanceof Error?error.message:'unknown');return json({error:'Policy decision unavailable.'},503);}
}));
