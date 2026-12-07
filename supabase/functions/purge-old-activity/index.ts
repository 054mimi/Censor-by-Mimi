/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { serviceClient } from '../_shared/adminAuth.ts';
import { constantTimeEqual,handler,json } from '../_shared/http.ts';
/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  const expected=Deno.env.get('ACTIVITY_PURGE_TOKEN');const provided=req.headers.get('x-purge-token');
  if(!expected||expected.length<32||!provided||!constantTimeEqual(provided,expected))return json({error:'Activity purge authorization failed.'},401);
  const db=serviceClient();const cutoff=new Date(Date.now()-90*24*60*60*1000).toISOString();let deleted=0;
  for(let batch=0;batch<50;batch++){
    const {data:oldRows,error:readError}=await db.from('activity_logs').select('id').lt('created_at',cutoff).limit(1000);
    if(readError)return json({error:'Expired activity rows could not be read.'},503);if(!oldRows?.length)break;
    const {error}=await db.from('activity_logs').delete().in('id',oldRows.map(row=>row.id));if(error)return json({error:'Expired activity rows could not be removed.'},503);deleted+=oldRows.length;
  }
  return json({deleted,retentionDays:90,cutoff});
}));
