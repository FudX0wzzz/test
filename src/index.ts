import { OverlayApp } from './components/OverlayApp';

document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('root');
  if (!root) return;
  const app = new OverlayApp(root);
  app.mount();
});
