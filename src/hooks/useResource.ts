/* Censor by Mimi source guide: Reusable React hook that coordinates shared asynchronous dashboard data access. */
import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../services/supabase/client';

/** Shared React hook useResource; composes shared state/services with the dashboard UI for its feature area. */
export function useResource<T>(loader:()=>Promise<T>,key:string) {
  const [data,setData]=useState<T|null>(null);const [loading,setLoading]=useState(isSupabaseConfigured);const [error,setError]=useState<string|null>(null);const [revision,setRevision]=useState(0);
  const reload=useCallback(()=>setRevision(value=>value+1),[]);
  useEffect(()=>{
    let alive=true;
    if(!isSupabaseConfigured){setData(null);setLoading(false);setError(null);return ()=>{alive=false;};}
    setLoading(true);setError(null);
    void loader().then(value=>{if(alive)setData(value);}).catch(reason=>{if(alive)setError(reason instanceof Error?reason.message:'Request failed.');}).finally(()=>{if(alive)setLoading(false);});
    return ()=>{alive=false;};
  },[key,revision]);
  return {data,loading,error,reload,setData};
}
