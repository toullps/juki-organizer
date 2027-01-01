import * as A from '../core/actions';
import * as M from '../core/money';
import { all, get, type Money } from '../core/model';
import { describeRule } from '../core/recurrence';
import { useDb, useNow, useSettings, useStore } from '../app/store';
import { usePatch } from '../app/ui';
import { AutoText, Button, DateInput, Field, Pick, Sheet, Toggle } from '../ui/kit';
import { MoneyInput } from './moneyparts';
import { RuleEditor } from './parts';

export function MoneySheet({ id, onClose }: { id: string; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const { spend } = useSettings();
  const { today } = useNow();
  const m = get(db, 'money', id);
  if (!m) return null;
  const save = (f: Partial<Money>) => patch('money', id, f);
  const cards = all(db, 'card');
  const locked = M.hasPaidOcc(db, id);
  const cats = [...new Set([...spend, ...(m.category ? [m.category] : [])])];
  const setCard = (cardId?: string) => save(cardId ? { cardId, bill: undefined, paid: false, paidOn: undefined } : { cardId: undefined, times: undefined, bill: undefined, skip: undefined, src: undefined, ...(m.rule ? {} : { paid: m.date <= today, paidOn: m.date <= today ? m.date : undefined }) });
  return (
    <Sheet title={m.adjust ? 'Acerto do saldo' : m.flow === 'in' ? 'Entrada' : 'Gasto ou conta'} onClose={onClose}>
      <div className="stack">
        <AutoText className="big" aria-label="Nome" required value={m.title} onSave={(title) => save({ title })} />
        <div className="two">
          <Field label="Valor">{(x) => <MoneyInput id={x} value={m.cents} onSave={(v) => v && save({ cents: v })} />}</Field>
          <Field label={m.cardId ? 'Dia da compra' : m.rule ? 'Primeiro dia' : m.paid ? 'Dia' : m.flow === 'in' ? 'Previsto para' : 'Vence em'}>{(x) => <DateInput id={x} disabled={locked} value={m.date} onPick={(date) => date && save({ date, bill: undefined, ...(m.paid ? { paidOn: date } : {}) })} />}</Field>
        </div>
        {!m.adjust && <>
          {!m.cardId && !m.rule && <Toggle label={m.flow === 'in' ? 'Já recebi' : 'Já paguei'} on={!!m.paid} onChange={(paid) => save({ paid, paidOn: paid ? today : undefined })} />}
          {m.flow === 'out' && <Field label="Categoria">{() => <Pick label="Categoria" clearable value={m.category} options={cats.map((x) => [x, x] as const)} onPick={(category) => save({ category })} />}</Field>}
          {cards.length > 0 && !locked && !m.debtId && <Field label="Cartão">{() => <Pick label="Cartão" value={m.cardId ?? ''} options={[['', 'Sem cartão'], ...cards.map((k) => [k.id, k.name] as [string, string])]} onPick={(v) => setCard(v || undefined)} />}</Field>}
          <details>
            <summary>Mais opções</summary>
            <div className="stack">
              {m.cardId && !m.rule && <Field label="Parcelas">{(x) => <input id={x} type="number" min={1} max={72} value={m.times ?? 1} onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 72) save({ times: n > 1 ? n : undefined }); }} />}</Field>}
              {locked
                ? <div><p>Repete {m.rule && describeRule(m.rule)}{m.rule?.until ? `, até ${m.rule.until.split('-').reverse().join('/')}` : ''}.</p>{!m.rule?.until && <Button onClick={() => store.run(() => [{ ...m, rule: { ...m.rule!, until: today } }], 'Não repete mais depois de hoje')}>Parar de repetir</Button>}</div>
                : !(m.times && m.times > 1) && <Field label={m.rule ? `Repete ${describeRule(m.rule)}` : 'Repetir'}>{() => <RuleEditor rule={m.rule} start={m.date} onChange={(rule) => store.run((_, c) => M.setMoneyRule(c, m, rule))} />}</Field>}
              <Field label="Anotação">{(x) => <AutoText id={x} multiline value={m.note ?? ''} onSave={(note) => save({ note: note || undefined })} />}</Field>
            </div>
          </details>
        </>}
        <div className="actions quiet"><Button kind="text" onClick={() => { store.run((d, c) => M.removeMoney(d, c, m), 'Apagado'); onClose(); }}>{m.rule ? 'Apagar com o histórico' : 'Apagar'}</Button></div>
      </div>
    </Sheet>
  );
}
type Which = { kind: 'card' | 'debt' | 'jar'; id: string };
export function GroupSheet({ kind, id, onClose }: Which & { onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const patch = usePatch();
  const card = kind === 'card' ? get(db, 'card', id) : undefined;
  const debt = kind === 'debt' ? get(db, 'debt', id) : undefined;
  const jar = kind === 'jar' ? get(db, 'jar', id) : undefined;
  const inUse = card && all(db, 'money').some((m) => m.cardId === id);
  if (card) return (
    <Sheet title="Cartão" onClose={onClose}><div className="stack">
      <AutoText className="big" aria-label="Nome do cartão" required value={card.name} onSave={(name) => patch('card', id, { name })} />
      <div className="two">{([['closeDay', 'Fecha no dia'], ['dueDay', 'Vence no dia']] as const).map(([k, l]) => <Field key={k} label={l}>{(x) => <input id={x} type="number" min={1} max={31} value={card[k]} onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 31) patch('card', id, { [k]: n }); }} />}</Field>)}</div>
      <p className="fine">Compra feita no dia em que fecha já vai para a fatura seguinte.</p>
      <Field label="Limite (opcional)">{(x) => <MoneyInput id={x} optional value={card.limit} onSave={(limit) => patch('card', id, { limit })} />}</Field>
      {inUse ? <p className="fine">Este cartão tem compras, por isso não pode ser apagado.</p> : <div className="actions"><Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, card), 'Cartão apagado'); onClose(); }}>Apagar</Button></div>}
    </div></Sheet>);
  if (debt) return (
    <Sheet title="Dívida" onClose={onClose}><div className="stack">
      <AutoText className="big" aria-label="Nome da dívida" required value={debt.name} onSave={(name) => patch('debt', id, { name })} />
      <Field label="Valor total" hint="O quanto era ao cadastrar. O que já foi pago aqui é descontado sozinho.">{(x) => <MoneyInput id={x} value={debt.total} onSave={(v) => v && patch('debt', id, { total: v })} />}</Field>
      <Field label="Anotação">{(x) => <AutoText id={x} multiline value={debt.note ?? ''} onSave={(note) => patch('debt', id, { note: note || undefined })} />}</Field>
      <div className="actions"><Button kind="text" onClick={() => { store.run((_, c) => A.remove(c, debt), 'Dívida apagada. Os pagamentos continuam no histórico.'); onClose(); }}>Apagar</Button></div>
    </div></Sheet>);
  if (jar) return (
    <Sheet title="Reserva" onClose={onClose}><div className="stack">
      {jar.wishId && get(db, 'wish', jar.wishId) ? <p>O nome e o valor vêm da wishlist.</p> : <>
        <AutoText className="big" aria-label="Nome da reserva" required value={jar.name} onSave={(name) => patch('jar', id, { name })} />
        <Field label="Quero juntar (opcional)">{(x) => <MoneyInput id={x} optional value={jar.goal} onSave={(goal) => patch('jar', id, { goal })} />}</Field></>}
      <div className="actions"><Button kind="text" onClick={() => { store.run((d, c) => M.removeJar(d, c, jar), 'Reserva apagada. O valor voltou para o disponível.'); onClose(); }}>Apagar</Button></div>
    </div></Sheet>);
  return null;
}
