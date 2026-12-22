import { type ReactNode, useRef } from 'react';
import { Btn } from '../../kit.tsx';
/** A button that opens the device's file chooser. */
export const FilePick = ({ accept, multiple, onFiles, children, icon, kind, small }: { accept: string; multiple?: boolean; onFiles: (f: File[]) => void; children: ReactNode; icon?: string; kind?: 'primary' | 'plain' | 'ghost'; small?: boolean }) => {
  const r = useRef<HTMLInputElement>(null);
  return <><Btn icon={icon} kind={kind} small={small} onClick={() => r.current!.click()}>{children}</Btn><input ref={r} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f); }} /></>;
};
