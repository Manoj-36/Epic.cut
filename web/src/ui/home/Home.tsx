import { Btn } from '../kit.tsx';
import { set } from '../store.ts';
export const Home = () => <div className="home"><Btn kind="primary" onClick={() => set({ view: 'editor' })}>New project</Btn></div>;
