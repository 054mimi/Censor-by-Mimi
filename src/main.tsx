/* Censor by Mimi source guide: React administrator dashboard source */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { AuthProvider } from './app/providers/AuthProvider';
import { ToastProvider } from './app/providers/ToastProvider';
import { ThemeProvider } from './app/providers/ThemeProvider';
import './styles/global.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ToastProvider>
      <AuthProvider>
        <ThemeProvider><App /></ThemeProvider>
      </AuthProvider>
    </ToastProvider>
  </React.StrictMode>,
);
