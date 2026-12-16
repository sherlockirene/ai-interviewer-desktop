import React from 'react';
import ReactDom from 'react-dom/client';

import { AppRoot } from './app/AppRoot';
import './globals.css';
import { initializeSileroVadRendererBridge } from './shared/runtime/sileroVadRendererBridge';

initializeSileroVadRendererBridge();

ReactDom.createRoot(document.querySelector('app') as HTMLElement).render(
  <React.StrictMode>
    <AppRoot />
  </React.StrictMode>
);
