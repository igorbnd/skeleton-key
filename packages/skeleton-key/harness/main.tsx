// Dev-only harness entry: mounts the whole app on the fixture config.
// "Try the demo" loads the vault served by the harness Vite plugin (dates relative to today).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SkeletonKeyApp } from '../src/ui';
import { harnessConfig } from './fixture';

const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><SkeletonKeyApp config={harnessConfig} /></StrictMode>);
