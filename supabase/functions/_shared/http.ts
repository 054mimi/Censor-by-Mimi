export const corsHeaders={
  'Access-Control-Allow-Origin':Deno.env.get('DASHBOARD_ORIGIN')??'http://localhost:5173',
  'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type, x-device-token, x-dns-service-token, x-purge-token',
  'Access-Control-Allow-Methods':'POST, GET, OPTIONS',
};
export function json(body:unknown,status=200,headers:HeadersInit={}){return new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json; charset=utf-8',...headers}});}
export async function handler(request:Request,action:(request:Request)=>Promise<Response>){
  if(request.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
  if(request.method!=='POST'&&request.method!=='GET')return json({error:'Method not allowed.'},405);
  try{return await action(request);}catch(error){if(error instanceof Response){const headers=new Headers(error.headers);for(const [name,value] of Object.entries(corsHeaders))headers.set(name,value);const body=await error.text();return new Response(body,{status:error.status,headers});}console.error('Edge function error:',error instanceof Error?error.message:'unknown');return json({error:'The request could not be completed.'},500);}
}
export async function readJson(request:Request):Promise<Record<string,unknown>>{
  const length=Number(request.headers.get('content-length')??'0');if(length>16_384)throw new Response('Request body is too large.',{status:413});
  let value:unknown;try{value=await request.json();}catch{throw new Response('Invalid JSON body.',{status:400});}
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Response('JSON object required.',{status:400});
  return value as Record<string,unknown>;
}
export function constantTimeEqual(left:string,right:string){const a=new TextEncoder().encode(left);const b=new TextEncoder().encode(right);let mismatch=a.length^b.length;const length=Math.max(a.length,b.length);for(let i=0;i<length;i++)mismatch|=(a[i]??0)^(b[i]??0);return mismatch===0;}
