import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist/wght.css';
import './ui/theme.css';
import { App } from './ui/App.tsx';
import { loadFonts } from './engine/fonts.ts';
import { appBase } from './ui/player.ts';

createRoot(document.getElementById('root')!).render(<App />);
void loadFonts(appBase());
