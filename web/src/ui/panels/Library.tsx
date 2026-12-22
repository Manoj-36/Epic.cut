// The left panel on desktop, a sheet on the phone. Each entry is its own file.
import { Media } from './Media.tsx';
import { Audio } from './Audio.tsx';
import { Text } from './Text.tsx';
import { Stickers } from './Stickers.tsx';
import { Effects } from './Effects.tsx';
import { Transitions } from './Transitions.tsx';
import { Captions } from './Captions.tsx';
import { Filters } from './Filters.tsx';
import { AdjustLayer } from './AdjustLayer.tsx';
import { Templates } from './Templates.tsx';

export const LIBRARY = [
  { id: 'media', name: 'Media', icon: 'media' }, { id: 'audio', name: 'Audio', icon: 'audio' }, { id: 'text', name: 'Text', icon: 'text' }, { id: 'stickers', name: 'Stickers', icon: 'stickers' },
  { id: 'effects', name: 'Effects', icon: 'effects' }, { id: 'transitions', name: 'Transitions', icon: 'transitions' }, { id: 'captions', name: 'Captions', icon: 'captions' }, { id: 'filters', name: 'Filters', icon: 'filters' },
  { id: 'adjust', name: 'Adjust', icon: 'adjust' }, { id: 'templates', name: 'Templates', icon: 'templates' },
];
const VIEW: Record<string, () => React.JSX.Element> = { media: Media, audio: Audio, text: Text, stickers: Stickers, effects: Effects, transitions: Transitions, captions: Captions, filters: Filters, adjust: AdjustLayer, templates: Templates };
export const Library = ({ id }: { id: string }) => { const V = VIEW[id] ?? Media; return <V />; };
