/* Censor by Mimi source guide: Shared application layout and navigation component used by routed dashboard pages. */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { useNavigate, useLocation, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AppShell } from './AppShell';
import { AuthProvider } from '../../app/providers/AuthProvider';
import { ThemeProvider } from '../../app/providers/ThemeProvider';
import { ToastProvider } from '../../app/providers/ToastProvider';

(globalThis as typeof globalThis & {IS_REACT_ACT_ENVIRONMENT:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
let root:ReturnType<typeof createRoot>|null=null;let container:HTMLDivElement|null=null;
afterEach(async()=>{if(root)await act(async()=>root?.unmount());root=null;container?.remove();container=null;});

function TestNavigationState(){const location=useLocation();const navigate=useNavigate();return createElement('div',null,createElement('span',{'data-testid':'current-path'},location.pathname),createElement('button',{'data-testid':'back',onClick:()=>navigate(-1)},'Back'));}

describe('shared React navigation shell',()=>{
  it('changes the client route and active indicator without replacing the shell',async()=>{
    container=document.createElement('div');document.body.append(container);
    root=createRoot(container);
    const routes=createElement(MemoryRouter,{initialEntries:['/dashboard']},createElement('div',null,
      createElement(Routes,null,
        createElement(Route,{path:'/dashboard',element:createElement(AppShell,null,createElement('p',null,'Overview page body'))}),
        createElement(Route,{path:'/protection',element:createElement(AppShell,null,createElement('p',null,'Protection page body'))}),
      ),createElement(TestNavigationState),
    ));
    await act(async()=>root?.render(createElement(ToastProvider,null,createElement(AuthProvider,null,createElement(ThemeProvider,null,routes)))));
    expect(container.querySelector('.nav-item.active')?.getAttribute('href')).toBe('/dashboard');
    const protectionLink=container.querySelector<HTMLAnchorElement>('a[href="/protection"]');
    expect(protectionLink).not.toBeNull();
    await act(async()=>protectionLink?.click());
    expect(container.querySelector('[data-testid="current-path"]')?.textContent).toBe('/protection');
    expect(container.querySelector('.nav-item.active')?.getAttribute('href')).toBe('/protection');
    expect(container.querySelector('.sidebar')).not.toBeNull();
    const back=container.querySelector<HTMLButtonElement>('[data-testid="back"]');
    await act(async()=>back?.click());
    expect(container.querySelector('[data-testid="current-path"]')?.textContent).toBe('/dashboard');
  });
});
