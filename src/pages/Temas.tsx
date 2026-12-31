import type { ReactNode } from 'react';
import * as A from '../core/actions';
import type { Charm, Settings } from '../core/model';
import { BACKDROPS, CHARMS, EMBLEMS, isOpen, PALETTES, type Look } from '../core/themes';
import { useDb, useSettings, useStore } from '../app/store';
import { Card, Field, LineBow } from '../ui/kit';
import { Pixel } from '../ui/pixel';

export const Emblems = ({ value, onPick }: { value: Charm; onPick: (c: Charm) => void }) => <div className="swatches emblems" role="group" aria-label="Símbolo">{EMBLEMS.map((e) => <button type="button" key={e.id} aria-pressed={value === e.id} onClick={() => onPick(e.id)}><Pixel name={e.id} />{e.name}</button>)}</div>;
export function Themes() {
  const db = useDb();
  const store = useStore();
  const s = useSettings();
  if (store.guest) return <Card title="Símbolo"><Emblems value={s.charm} onPick={(charm) => store.run((d, c) => A.saveSettings(d, c, { charm }))} /></Card>;
  const dark = document.documentElement.dataset.theme;
  const group = <K extends 'palette' | 'backdrop' | 'charm'>(key: K, label: string, list: Look<Settings[K]>[], show: (id: Settings[K]) => ReactNode) => (
    <Field label={label}>{() => <div className="swatches" role="group" aria-label={label}>{list.map((l) => { const open = isOpen(db, l) || s[key] === l.id; return (
      <button type="button" key={l.id} disabled={!open} aria-pressed={s[key] === l.id} onClick={() => store.run((d, c) => A.saveSettings(d, c, { [key]: l.id } as Partial<Settings>))}>{show(l.id)}{l.name}{!open && <small>nível {l.level}</small>}</button>); })}</div>}</Field>
  );
  return (
    <Card title="Temas"><div className="stack">
      {group('palette', 'Cores', PALETTES, (id) => <span className="swatch" data-palette={id} data-theme={dark} data-contrast="soft" aria-hidden="true" />)}
      {group('charm', 'Desenho', CHARMS, (id) => <span className="swatch" aria-hidden="true"><LineBow className="" only={id} /></span>)}
      {group('backdrop', 'Fundo', BACKDROPS, (id) => <span className={`swatch b-${id}`} aria-hidden="true" />)}
      {s.game && <p className="fine">As outras opções abrem com o tempo, conforme você sobe de nível.</p>}
    </div></Card>
  );
}
