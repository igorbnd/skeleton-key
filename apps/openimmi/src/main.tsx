import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { SkeletonKeyApp } from '@skeleton-key/kit/ui';
import { openImmiConfig } from './config';
import './theme.css';

/** Codes only. Nothing is logged and nothing leaves the device. */
const report = (code: string): void => void code;
const root = document.body.firstElementChild;
if (root) {
  createRoot(root).render(<StrictMode><SkeletonKeyApp config={openImmiConfig} onUiError={report} /></StrictMode>);
}
try {
  registerSW({ immediate: true, onRegisterError: () => report('SERVICE_WORKER_UNAVAILABLE') });
} catch {
  report('SERVICE_WORKER_UNAVAILABLE');
}
