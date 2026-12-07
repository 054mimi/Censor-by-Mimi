/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { handler,json,readJson } from '../_shared/http.ts';
import { requireAdministrator } from '../_shared/adminAuth.ts';

/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  const {db}=await requireAdministrator(req);const body=await readJson(req);
  if(typeof body.websiteId!=='string'||!['verified','rejected','pending'].includes(String(body.reviewStatus)))return json({error:'A website id and valid review status are required.'},400);
  const reviewStatus=String(body.reviewStatus);const {data:website,error:readError}=await db.from('websites').select('id,domain,classification,confidence').eq('id',body.websiteId).maybeSingle();
  if(readError)return json({error:'Website record could not be loaded.'},503);if(!website)return json({error:'Website record not found.'},404);
  if(reviewStatus==='verified'&&(!website.classification||website.confidence===null))return json({error:'A classification and confidence are required before verification.'},409);
  const {error}=await db.from('websites').update({review_status:reviewStatus,verified_at:reviewStatus==='verified'?new Date().toISOString():null}).eq('id',website.id);
  if(error)return json({error:'Classification review could not be saved.'},503);
  if(reviewStatus==='verified')await db.from('temporary_allow_leases').delete().eq('domain',website.domain);
  await db.from('activity_logs').insert({event_type:'classification_review',domain:website.domain,action_taken:reviewStatus,classification_result:website.classification??'unclassified'});
  return json({ok:true,reviewStatus});
}));
