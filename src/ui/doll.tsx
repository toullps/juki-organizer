import { useEffect, useRef, useState, type CSSProperties } from 'react';
import juki from '../assets/juki.png';
import jukiFace from '../assets/juki-rosto.png';
import par from '../assets/par.png';
import parFace from '../assets/par-rosto.png';
import { useSettings, useStore } from '../app/store';

/** Os bonequinhos dos dois. Cada arquivo tem 7 quadros lado a lado: parado, respirando, piscando, dois passos e dois de tchau. */
export type Who = 'juki' | 'par';
export type Act = 'idle' | 'walk' | 'wave' | 'hop';
const ART = { juki: { sheet: juki, face: jukiFace, ratio: 53 / 82 }, par: { sheet: par, face: parFace, ratio: 48 / 78 } };
export const faceOf = (who: Who) => ART[who].face;
/** O desta conta, ou o da outra. */
export const useWho = (mine = true): Who => (useStore().guest === mine ? 'par' : 'juki');
/** Antes de a conta abrir, vale a última aparência deste aparelho. */
export const lastWho = (): Who => (document.documentElement.dataset.palette === 'gotico' ? 'par' : 'juki');
export const useStill = () => { const { motion } = useSettings(); return !motion || window.matchMedia('(prefers-reduced-motion: reduce)').matches; };

export const Doll = ({ who, act = 'idle', size }: { who: Who; act?: Act; size?: number }) => <span className={`doll act-${act}`} aria-hidden="true" style={{ '--doll': `url("${ART[who].sheet}")`, aspectRatio: ART[who].ratio, ...(size ? { height: size } : {}) } as CSSProperties} />;
export const MyDoll = ({ act, size }: { act?: Act; size?: number }) => <Doll who={useWho()} act={act} size={size} />;

/** Ao tocar, ele reage e fala. Cada toque traz a próxima frase. */
export function useReact(says: string[]) {
  const [now, set] = useState<{ act: Act; text?: string }>({ act: 'idle' });
  const n = useRef(0), timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);
  const play = (act: Act, text?: string) => {
    timers.current.forEach(window.clearTimeout);
    set({ act, text });
    timers.current = [window.setTimeout(() => set((x) => ({ ...x, act: 'idle' })), 1500), window.setTimeout(() => set({ act: 'idle' }), 4200)];
  };
  const poke = () => { play(n.current % 2 ? 'hop' : 'wave', says[n.current % Math.max(1, says.length)]); n.current++; };
  return { ...now, poke, play };
}
/** O bonequinho da tela Hoje. */
export function HelloDoll({ says }: { says: string[] }) {
  const who = useWho(), r = useReact(says);
  return <button type="button" className="doll-hello" aria-label="Cumprimentar o bonequinho" onClick={r.poke}>{r.text && <span className="doll-say" role="status">{r.text}</span>}<Doll who={who} act={r.act} /></button>;
}
