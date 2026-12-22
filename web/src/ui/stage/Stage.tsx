import { useEffect, useRef } from 'react';
import { player } from '../store.ts';
export const Stage = () => { const r = useRef<HTMLDivElement>(null); useEffect(() => { r.current!.append(player.canvas); }, []); return <div className="stage" ref={r} />; };
