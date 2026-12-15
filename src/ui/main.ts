// Browser / Capacitor entry point for the Screens app (`app/index.html` loads `./src/ui/main.js`).

import { CultivationApp } from './app.ts';

function boot(): void {
  const root = document.getElementById('app');
  if (!root) throw new Error('Missing #app root element.');
  const app = new CultivationApp(root);
  app.mount();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
