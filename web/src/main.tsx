import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist/wght.css';
import './ui/theme.css';
import { App } from './ui/App.tsx';
import './ui/home/shell.ts';
import { allFonts } from './engine/fonts.ts';
import { appBase } from './ui/player.ts';

if (self !== top && /iPhone|iPod/.test(navigator.userAgent)) document.documentElement.classList.add('framed');
createRoot(document.getElementById('root')!).render(<App />);
void allFonts(appBase());
