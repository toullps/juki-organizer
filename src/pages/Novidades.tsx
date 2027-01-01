import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNews, useUs, type Fresh } from '../app/us';
import { Button } from '../ui/kit';
import { Face } from './Us';

const STAY = 9000, MAX = 3;
/** Avisos do que a outra pessoa acabou de fazer no us, em qualquer página. Com o app escondido, esperam a volta. */
export function Novidades() {
  const { news, us } = useNews(), { name } = useUs();
  const go = useNavigate(), box = useRef<HTMLDivElement>(null);
  const [here, set] = useState(!document.hidden);
  useEffect(() => { const on = () => set(!document.hidden); document.addEventListener('visibilitychange', on); return () => document.removeEventListener('visibilitychange', on); }, []);
  const shown = news.slice(-MAX).reverse(), rest = news.length - shown.length, last = shown[0]?.id;
  // Volta para a frente a cada novidade, também por cima de uma janela aberta.
  useEffect(() => { const el = box.current!; if (el.matches(':popover-open')) el.hidePopover(); if (last) el.showPopover(); }, [last]);
  return <div className="news" role="status" popover="manual" ref={box}>
    {shown.map((n) => <Item key={n.id} n={n} name={name} here={here} onGone={us.seen} onOpen={() => { us.seen(n.id); go(n.to); }} />)}
    {rest > 0 && <button type="button" className="news-card news-more" onClick={() => { us.clear(); go('/us'); }}>e mais {rest} {rest === 1 ? 'novidade' : 'novidades'} no us</button>}
  </div>;
}
function Item({ n, name, here, onGone, onOpen }: { n: Fresh; name: string; here: boolean; onGone: (id: number) => void; onOpen: () => void }) {
  const [hold, set] = useState(false);
  useEffect(() => { if (!here || hold) return; const t = window.setTimeout(() => onGone(n.id), STAY); return () => window.clearTimeout(t); }, [here, hold, n.id, onGone]);
  return <div className="news-card" onPointerEnter={(e) => e.pointerType === 'mouse' && set(true)} onPointerLeave={() => set(false)} onFocus={() => set(true)} onBlur={() => set(false)}>
    <button type="button" className="news-open" onClick={onOpen}><Face mine={false} /><span><b>{name} {n.text}</b>{n.body && <small>{n.body}</small>}</span></button>
    <Button kind="text" aria-label="Fechar aviso" onClick={() => onGone(n.id)}>×</Button>
  </div>;
}
