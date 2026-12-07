/* Censor by Mimi source guide: React administrator dashboard source */
import { describe, expect, it } from 'vitest';
import { matchRoutes } from 'react-router-dom';
import { appRoutes } from './router';

describe('administrator route table',()=>{
  const paths=['/dashboard','/protection','/categories','/websites','/devices','/dns-management','/policies','/intelligence','/settings','/diagnostics'];
  it('matches each page at its own URL for direct entry and refresh fallback',()=>{
    for(const path of paths){
      const match=matchRoutes(appRoutes,path);
      expect(match?.at(-1)?.route.path).toBe(path);
    }
  });
  it('provides a not-found route for unknown paths',()=>{
    expect(matchRoutes(appRoutes,'/not-a-page')?.at(-1)?.route.path).toBe('*');
  });
});
