import { useEffect, useState } from 'react';
import { brl, parseCents } from '../core/money';

const plain = (c: number | undefined) => (c === undefined ? '' : (c / 100).toFixed(2).replace('.', ','));
/** Campo de valor: aceita 45, 45,90 ou 1.234,56 e salva ao sair. */
export function MoneyInput({ id, value, onSave, label, placeholder = '0,00', optional }: { id?: string; value?: number; onSave: (cents: number | undefined) => void; label?: string; placeholder?: string; optional?: boolean }) {
  const [text, set] = useState(plain(value));
  const [bad, setBad] = useState(false);
  useEffect(() => set(plain(value)), [value]);
  const save = () => {
    if (!text.trim()) { setBad(false); if (optional) { if (value !== undefined) onSave(undefined); } else set(plain(value)); return; }
    const v = parseCents(text);
    setBad(v === undefined);
    if (v !== undefined && v !== value) onSave(v);
    if (v !== undefined) set(plain(v));
  };
  return <><span className="money-in"><i aria-hidden="true">R$</i><input id={id} aria-label={label} inputMode="decimal" autoComplete="off" placeholder={placeholder} aria-invalid={bad} value={text} onChange={(e) => { set(e.target.value); setBad(false); }} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} /></span>{bad && <small role="alert">Escreva só o valor, como 45,90.</small>}</>;
}
export const Cash = ({ cents, className = '' }: { cents: number; className?: string }) => <span className={`cash ${className}`}>{brl(cents)}</span>;
export const Bar = ({ value, total, label }: { value: number; total: number; label: string }) => <div className="bar" role="img" aria-label={label}><i style={{ width: `${total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0}%` }} /></div>;
