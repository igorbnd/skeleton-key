// Dev-only harness entry: mounts the whole app on the fixture config.
// "Try the demo" loads the vault served by the harness Vite plugin (dates relative to today).
// `?scenario=ok|wrong-app|too-large|blocked|invalid` swaps the folder picker for a fake folder (see scenarios.tsx).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SkeletonKeyApp } from '../src/ui';
import { harnessConfig } from './fixture';
import { SCENARIOS, ScenarioApp } from './scenarios';
import type { Scenario } from './scenarios';
import '../src/ui/tokens.css';
import '../src/ui/app/shell.css';

const requested = new URLSearchParams(window.location.search).get('scenario');
const scenario = SCENARIOS.find((s): s is Scenario => s === requested);
const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>{scenario ? <ScenarioApp scenario={scenario} /> : <SkeletonKeyApp config={harnessConfig} />}</StrictMode>,
  );
}
