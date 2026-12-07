/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { handler,json,readJson } from '../_shared/http.ts';
import { requireAdministrator } from '../_shared/adminAuth.ts';
import { decideDomain } from '../_shared/decision.ts';
import { normalizeDomain } from '../_shared/domainRules.ts';

/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  if(req.method!=='POST')return json({error:'Method not allowed.'},405);
  const {db}=await requireAdministrator(req);const body=await readJson(req);
  if(typeof body.domain!=='string'||body.domain.length>2048)return json({error:'A valid domain value is required.'},400);
  let domain:string;try{domain=normalizeDomain(body.domain);}catch(error){return json({error:error instanceof Error?error.message:'Invalid domain.'},400);}
  try{return json(await decideDomain(db,domain));}catch{return json({error:'Classification service unavailable.'},503);}
}));
