import type { Day } from './dates';

/** Todo registro do app é um Rec com identidade única. Módulos nunca guardam cópias: eles apontam para o id. */
export interface Base {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}
export type Energy = 1 | 2 | 3;
export type Freq = 'day' | 'week' | 'month' | 'year';
export interface Rule {
  freq: Freq;
  every: number;
  /** Só para freq "week": 0 = domingo. */
  weekdays?: number[];
  until?: Day;
}
export interface Step { id: string; title: string; done: boolean }
export type TaskStatus = 'open' | 'doing' | 'done' | 'archived' | 'cancelled';

export interface Task extends Base {
  kind: 'task';
  title: string;
  status: TaskStatus;
  /** Quando pretende fazer. */
  date?: Day;
  time?: string;
  /** Até quando precisa estar pronto. */
  deadline?: Day;
  priority?: 1 | 2 | 3;
  minutes?: number;
  energy?: Energy;
  area?: string;
  projectId?: string;
  firstStep?: string;
  steps?: Step[];
  description?: string;
  dependsOn?: string[];
  rule?: Rule;
  doneOn?: Day;
}
/** Ocorrência de uma tarefa que se repete. `date` é o dia original e faz parte do id. */
export interface Occurrence extends Base {
  kind: 'occurrence';
  taskId: string;
  date: Day;
  movedTo?: Day;
  status: 'open' | 'done' | 'skipped';
  doneOn?: Day;
}
export interface Habit extends Base {
  kind: 'habit';
  name: string;
  minimum?: string;
  rule: Rule;
  start: Day;
  /** Quantidade por dia, opcional: 6 copos, 20 minutos. */
  target?: number;
  unit?: string;
  time?: string;
  paused?: boolean;
  routine?: string;
  order: number;
}
export interface HabitLog extends Base {
  kind: 'habitLog';
  habitId: string;
  date: Day;
  level: 'none' | 'minimum' | 'full' | 'rest';
  amount?: number;
}
export interface Project extends Base {
  kind: 'project';
  name: string;
  status: 'open' | 'paused' | 'done' | 'archived';
  description?: string;
  deadline?: Day;
  area?: string;
  stages: Step[];
}
export interface CalEvent extends Base {
  kind: 'event';
  title: string;
  date: Day;
  time?: string;
  endTime?: string;
  note?: string;
  rule?: Rule;
  /** Período reservado: as sugestões não aparecem nele. */
  block?: boolean;
}
export interface Inbox extends Base {
  kind: 'inbox';
  text: string;
  status: 'open' | 'converted' | 'archived';
  convertedTo?: string;
}
export interface Note extends Base {
  kind: 'note';
  text: string;
  favorite?: boolean;
  projectId?: string;
}
export interface Focus extends Base {
  kind: 'focus';
  taskId?: string;
  label: string;
  date: Day;
  start: string;
  minutes: number;
}
export type Mode = 'complete' | 'essential' | 'light';
export interface DayState extends Base {
  kind: 'day';
  date: Day;
  energy?: Energy;
  mode?: Mode;
  priorities?: string[];
}
/** Extrato só de acréscimos: desfazer cria uma linha nova com sinal contrário. */
export interface Ledger extends Base {
  kind: 'ledger';
  source: string;
  label: string;
  date: Day;
  xp: number;
  points: number;
}
/** Foto escolhida pela pessoa para um lugar do app, já reduzida. */
export type PhotoSlot = 'topo' | 'menu' | 'cartao';
export interface Photo extends Base {
  kind: 'photo';
  slot: PhotoSlot;
  data: string;
  /** Parte vertical que aparece: 0 em cima, 100 embaixo. */
  y: number;
}
/** Todo valor é guardado em centavos inteiros. */
export interface Money extends Base {
  kind: 'money';
  title: string;
  cents: number;
  flow: 'in' | 'out';
  /** Dia em que aconteceu ou em que vence. */
  date: Day;
  /** Só para o que não repete nem está no cartão. */
  paid?: boolean;
  paidOn?: Day;
  category?: string;
  cardId?: string;
  /** Parcelas no cartão. */
  times?: number;
  rule?: Rule;
  debtId?: string;
  wishId?: string;
  /** Acerto do saldo: muda o dinheiro disponível, mas não é gasto nem ganho. */
  adjust?: boolean;
  note?: string;
}
/** Um mês pago (ou pulado) de algo que se repete. Guarda o valor da época. */
export interface MoneyOcc extends Base { kind: 'moneyOcc'; moneyId: string; date: Day; status: 'paid' | 'skipped'; cents: number; paidOn: Day }
export interface CreditCard extends Base { kind: 'card'; name: string; closeDay: number; dueDay: number; limit?: number }
/** Pagamento de fatura. `month` é o mês em que ela fecha: AAAA-MM. */
export interface Invoice extends Base { kind: 'invoice'; cardId: string; month: string; cents: number; paidOn: Day }
export interface Debt extends Base { kind: 'debt'; name: string; total: number; note?: string }
/** Reserva. O dinheiro continua seu, só fica separado do disponível. */
export interface Jar extends Base { kind: 'jar'; name: string; goal?: number; wishId?: string }
export interface JarMove extends Base { kind: 'jarMove'; jarId: string; cents: number; date: Day }
export type WishStatus = 'want' | 'research' | 'plan' | 'unlocked' | 'redeemed' | 'got' | 'removed';
export interface Wish extends Base {
  kind: 'wish';
  title: string;
  status: WishStatus;
  category?: string;
  link?: string;
  store?: string;
  cents?: number;
  favorite?: boolean;
  why?: string;
  wantBy?: Day;
  /** Custo na loja de recompensas. */
  points?: number;
  image?: string;
}
/** Recompensa da loja que pode ser resgatada várias vezes. */
export interface Treat extends Base { kind: 'treat'; title: string; points: number }
export interface Redeem extends Base { kind: 'redeem'; refId: string; title: string; points: number; date: Day; used?: boolean }
export type Reward = 'habit' | 'task' | 'stage' | 'focus' | 'project';
export interface WorkHours { days: number[]; start: string; end: string }
export interface Settings extends Base {
  kind: 'settings';
  name: string;
  theme: 'auto' | 'light' | 'dark';
  text: 'normal' | 'large' | 'larger';
  contrast: 'soft' | 'strong';
  motion: boolean;
  ornaments: boolean;
  hidden: string[];
  order: string[];
  areas: string[];
  work?: WorkHours;
  showOverdue: boolean;
  showProgress: boolean;
  game: boolean;
  rewards: Record<Reward, number>;
  spend: string[];
  /** Limite por mês de cada categoria de gasto, em centavos. */
  budgets: Record<string, number>;
  welcomed?: boolean;
}
export type Rec = Task | Occurrence | Habit | HabitLog | Project | CalEvent | Inbox | Note | Focus | DayState | Ledger | Settings | Photo
  | Money | MoneyOcc | CreditCard | Invoice | Debt | Jar | JarMove | Wish | Treat | Redeem;
export type Kind = Rec['kind'];
export type Of<K extends Kind> = Extract<Rec, { kind: K }>;
export type Db = ReadonlyMap<string, Rec>;

const indexes = new WeakMap<Db, Map<Kind, Rec[]>>();
export function all<K extends Kind>(db: Db, kind: K): Of<K>[] {
  let index = indexes.get(db);
  if (!index) {
    index = new Map();
    for (const r of db.values()) {
      if (r.deletedAt) continue;
      const list = index.get(r.kind);
      if (list) list.push(r);
      else index.set(r.kind, [r]);
    }
    indexes.set(db, index);
  }
  return (index.get(kind) ?? []) as Of<K>[];
}
export function get<K extends Kind>(db: Db, kind: K, id: string | undefined): Of<K> | undefined {
  const r = id ? db.get(id) : undefined;
  return r && r.kind === kind && !r.deletedAt ? (r as Of<K>) : undefined;
}

export const SETTINGS_ID = 'settings';
export const START: Day = '2027-01-01';
export const DEFAULT_SETTINGS: Settings = {
  kind: 'settings', id: SETTINGS_ID, createdAt: '', updatedAt: '',
  name: '', theme: 'auto', text: 'normal', contrast: 'soft', motion: true, ornaments: true,
  hidden: [], order: [],
  areas: ['Pessoal', 'Casa', 'Finanças', 'Trabalho', 'Bem-estar', 'Relacionamentos', 'Lazer'],
  showOverdue: false, showProgress: false, game: true,
  rewards: { habit: 5, task: 10, stage: 15, focus: 15, project: 100 },
  spend: ['Mercado', 'Casa', 'Transporte', 'Comida fora', 'Saúde', 'Lazer', 'Compras', 'Assinaturas'],
  budgets: {},
};
export const settingsOf = (db: Db): Settings => ({ ...DEFAULT_SETTINGS, ...get(db, 'settings', SETTINGS_ID) });
