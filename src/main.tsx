import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './styles.css';
import './themes.css';
import { keepFresh } from './app/fresh';
import { App } from './app/App';
import { applySize } from './ui/size';
import { recall } from './ui/look';

// No iPhone e iPad, tocar num campo com letra pequena aproxima a tela sozinho. Isso evita, e o zoom com dois dedos continua.
if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) {
  document.querySelector('meta[name=viewport]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover');
}

applySize();
recall();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
if (import.meta.env.PROD) keepFresh();
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js'); });
