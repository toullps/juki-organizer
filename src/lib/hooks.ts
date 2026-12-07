import { useEffect, useState } from 'react';
import { nowISO } from '@/domain/dates';

/** Horário atual, atualizado a cada `ms` (padrão: 30s). */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(nowISO());
  useEffect(() => {
    const id = window.setInterval(() => setNow(nowISO()), ms);
    const onVis = () => document.visibilityState === 'visible' && setNow(nowISO());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [ms]);
  return now;
}

export function useMediaQuery(q: string) {
  const [match, setMatch] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [q]);
  return match;
}

export const useIsDesktop = () => useMediaQuery('(min-width: 768px)');
export const useIsWide = () => useMediaQuery('(min-width: 1180px)');
