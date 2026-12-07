/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { handler,json } from '../_shared/http.ts';
import { requireAdministrator } from '../_shared/adminAuth.ts';
/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  await requireAdministrator(req);const endpoint=Deno.env.get('DNS_HEALTH_URL');const secret=Deno.env.get('DNS_HEALTH_TOKEN');const hostname=Deno.env.get('DNS_HOSTNAME')??null;
  if(!endpoint||!secret||secret.length<32)return json({status:'unconfigured',hostname,latencyMs:null,detail:'DNS health endpoint is not configured.'},503);
  try{if(new URL(endpoint).protocol!=='https:')return json({status:'unconfigured',hostname,latencyMs:null,detail:'DNS health endpoint must use HTTPS.'},503);}catch{return json({status:'unconfigured',hostname,latencyMs:null,detail:'DNS health endpoint is invalid.'},503);}
  const started=performance.now();
  try{const response=await fetch(endpoint,{headers:{authorization:`Bearer ${secret}`},signal:AbortSignal.timeout(4000),redirect:'error'});if(!response.ok)return json({status:'unhealthy',hostname,latencyMs:Math.round(performance.now()-started),detail:`Health endpoint returned ${response.status}.`},503);const result=await response.json() as {status?:string};if(result.status!=='healthy')return json({status:'unhealthy',hostname,latencyMs:Math.round(performance.now()-started),detail:'Resolver did not report healthy.'},503);return json({status:'healthy',hostname,latencyMs:Math.round(performance.now()-started)});}catch{return json({status:'unavailable',hostname,latencyMs:Math.round(performance.now()-started),detail:'Resolver health endpoint could not be reached.'},503);}
}));
