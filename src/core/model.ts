import type { Day } from './dates';

/** Todo registro do app é um Rec com identidade única. Módulos nunca guardam cópias: eles apontam para o id. */
export interface Base {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}
export type Remind = 'off' | 0 | 10 | 30 | 60 | 1440;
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
  /** Último dia, quando ocupa vários dias seguidos. Não vale junto com repetição. */
  endDate?: Day;
  time?: string;
  /** Até quando precisa estar pronto. */
  deadline?: Day;
  priority?: 1 | 2 | 3;
  minutes?: number;
  /** Quanto levou nas últimas vezes, em segundos. */
  times?: number[];
  energy?: Energy;
  area?: string;
  /** Só nas tarefas da casa: o cômodo escolhido à mão. Sem ele, vale o palpite pelo nome. */
  room?: string;
  projectId?: string;
  /** A etapa do projeto em que ela fica. Se a etapa não existe mais, vale como sem etapa. */
  stageId?: string;
  goalId?: string;
  topicId?: string;
  /** Só em estudos e trabalho: entrega, prova ou leitura. */
  what?: 'work' | 'exam' | 'reading';
  firstStep?: string;
  steps?: Step[];
  description?: string;
  dependsOn?: string[];
  rule?: Rule;
  doneOn?: Day;
  /** Minutos antes do horário; sem valor, vale o padrão. */
  remind?: Remind;
}
/** Ocorrência de uma tarefa que se repete. `date` é o dia original e faz parte do id. */
export interface Occurrence extends Base {
  kind: 'occurrence';
  taskId: string;
  date: Day;
  movedTo?: Day;
  /** Horário só desta vez. Sem valor, vale o da tarefa. */
  time?: string;
  status: 'open' | 'done' | 'skipped';
  doneOn?: Day;
}
export interface Habit extends Base {
  kind: 'habit';
  name: string;
  minimum?: string;
  /** O que a pessoa já faz e que puxa este hábito: "do café". */
  after?: string;
  rule: Rule;
  start: Day;
  /** Quantidade por dia, opcional: 6 copos, 20 minutos. */
  target?: number;
  unit?: string;
  /** Quanto levou nas últimas vezes, em segundos. */
  times?: number[];
  time?: string;
  paused?: boolean;
  /** Cor (tom das etiquetas) e desenho escolhidos. Sem isto, o app dá um de cada. */
  tone?: number;
  icon?: string;
  routine?: string;
  area?: string;
  goalId?: string;
  order: number;
}
export interface HabitLog extends Base {
  kind: 'habitLog';
  habitId: string;
  date: Day;
  level: 'none' | 'minimum' | 'full' | 'rest';
  amount?: number;
}
export type BlockType = 'words' | 'docs' | 'links' | 'song' | 'can' | 'why' | 'photos' | 'buy' | 'sizes' | 'list' | 'notes';
/** Uma peça do cantinho do projeto. Guardada (`off`), o que estava nela espera. */
export interface Block { id: string; type: BlockType; name?: string; off?: boolean }
/** Uma coisa dentro de uma peça: palavra, link, item de lista, frase. */
export interface Entry {
  id: string; block: string; title: string; note?: string; link?: string; done?: boolean; pos?: number;
  /** Como se fala uma palavra. */ say?: string;
  /** Quantas vezes seguidas lembrou, e quando foi a última. */ hits?: number; seen?: Day;
  /** Em projeto dos dois: quem ficou com isto, e a etapa da tarefa. */ who?: string; stage?: string;
  photo?: string;
}
/** O alto de um projeto, igual no pessoal e no dos dois. */
export interface Head {
  name: string; status: 'open' | 'paused' | 'done' | 'archived';
  tone?: number; icon?: string;
  /** Palavra que aparece na capa. */ mark?: string;
  kit?: string; blocks?: Block[];
  left?: string; leftOn?: Day;
}
export interface Project extends Base, Head {
  kind: 'project';
  description?: string;
  deadline?: Day;
  area?: string;
  goalId?: string;
  doneOn?: Day;
  stages: Step[];
  entries?: Entry[];
}
export interface CalEvent extends Base {
  kind: 'event';
  title: string;
  date: Day;
  /** Último dia, quando ocupa vários dias seguidos. Não vale junto com repetição. */
  endDate?: Day;
  area?: string;
  time?: string;
  endTime?: string;
  note?: string;
  rule?: Rule;
  /** Minutos de caminho até lá. Com eles, o aviso vem na hora de sair. */
  travel?: number;
  /** Dias em que a repetição não acontece. */
  skip?: Day[];
  topicId?: string;
  /** Período reservado: as sugestões não aparecem nele. */
  block?: boolean;
  /** Saiu da agenda porque o plano do us foi cancelado. */
  usOff?: boolean;
  remind?: Remind;
}
/** Nome antigo de uma anotação rápida. Não é mais criado, mas o que já existe continua aparecendo em Anotações. */
export interface Inbox extends NoteText { kind: 'inbox' }
export interface Note extends NoteText { kind: 'note' }
interface NoteText extends Base {
  text: string;
  /** Sem valor, está aberta. */
  status?: 'open' | 'converted' | 'archived';
  convertedTo?: string;
  favorite?: boolean;
  projectId?: string;
  topicId?: string;
  goalId?: string;
  mediaId?: string;
  /** A categoria da anotação. O nome do campo vem de quando eram pastas. */
  folder?: string;
  tags?: string;
  image?: string;
  /** Dia de mostrar de novo na tela Hoje. */
  showOn?: Day;
}
/** O que a pessoa respondeu a um aviso. `ref` identifica o item, o dia e o horário. */
export interface Nudge extends Base { kind: 'nudge'; ref: string; seen?: boolean; until?: string }
export interface Focus extends Base {
  kind: 'focus';
  taskId?: string;
  projectId?: string;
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
  /** A pessoa já decidiu o que fazer com o que sobrou do dia. */
  closed?: boolean;
  /** Recados da semana; fica no registro do domingo. */
  memo?: string;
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
export type PhotoSlot = 'topo' | 'menu' | 'cartao' | 'us' | `w-${string}` | `k-${string}` | `p-${string}`;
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
  /** Mês da primeira fatura, quando veio de uma fatura importada. */
  bill?: string;
  /** Parcelas anteriores à primeira fatura trazida: não aparecem. */
  skip?: number;
  /** De qual linha da fatura veio, para trazer de novo sem repetir. */
  src?: { key: string; cents: number };
  rule?: Rule;
  debtId?: string;
  wishId?: string;
  /** Acerto do saldo: muda o dinheiro disponível, mas não é gasto nem ganho. */
  adjust?: boolean;
  note?: string;
  /** Nasceu de um aviso do banco: a fatura reconhece esta compra em vez de repetir. */
  notice?: boolean;
}
/** Aviso do banco esperando o ok. Só vira dinheiro de verdade depois de conferido. */
export interface Bank extends Base { kind: 'bank'; title: string; cents?: number; flow: 'in' | 'out'; how?: 'credit' | 'debit' | 'pix' | 'boleto'; times?: number; date: Day; time?: string; /** O texto como chegou. */ text: string }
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
  /** Preço em outra moeda, como a loja mostrou. */
  abroad?: string;
  /** Ocasião em que gostaria de ganhar. */
  occasion?: string;
  /** Dia de perguntar se ainda quer. */
  restUntil?: Day;
  /** Custo na loja de recompensas. */
  points?: number;
  image?: string;
  /** O mesmo item na biblioteca. */
  mediaId?: string;
}
/** Recompensa da loja que pode ser resgatada várias vezes. */
export interface Treat extends Base { kind: 'treat'; title: string; points: number }
export interface Redeem extends Base { kind: 'redeem'; refId: string; title: string; points: number; date: Day; used?: boolean }
export type MediaStatus = 'want' | 'waiting' | 'doing' | 'paused' | 'done' | 'dropped' | 'again';
/** Item da biblioteca. `shelf` é uma prateleira do app ou o nome de uma criada pela pessoa. */
export interface Media extends Base {
  kind: 'media';
  shelf: string;
  title: string;
  status: MediaStatus;
  image?: string;
  /** Quantas vezes pediu outra lombada. */
  spine?: number;
  favorite?: boolean;
  owned?: boolean;
  creator?: string;
  genre?: string;
  platform?: string;
  format?: string;
  link?: string;
  /** Frases que quis guardar, com a página ou o capítulo. */
  quotes?: { id: string; text: string; at?: string; on: Day }[];
  /** Onde está e quanto tem: páginas, capítulos, episódios ou porcentagem. */
  at?: number;
  total?: number;
  unit?: string;
  season?: number;
  seasons?: number;
  hours?: number;
  awards?: string;
  fandom?: string;
  ship?: string;
  tags?: string;
  /** Fanfic ou série ainda sendo publicada. */
  ongoing?: boolean;
  release?: Day;
  /** Mostrar o lançamento na agenda. */
  follow?: boolean;
  /** Quanto costuma levar uma vez, para o "o que fazer agora". */
  minutes?: number;
  energy?: Energy;
  rating?: number;
  note?: string;
  startedOn?: Day;
  /** Item do us que os dois acompanham; o avanço daqui vai junto. */
  together?: string;
  /** Linha das listas do us que é esta mesma coisa, quando a linha já existia antes. */
  usItem?: string;
  /** Cada vez que terminou. Reler soma, nunca apaga. */
  finishes: Day[];
}
/** Avanço registrado. Corrigir para menos cria uma linha negativa. */
export interface MediaLog extends Base { kind: 'mediaLog'; mediaId: string; date: Day; amount: number; unit: string }
export type GoalType = 'done' | 'steps' | 'number' | 'money' | 'habit' | 'feel';
export type GoalSource = 'manual' | 'book' | 'fic' | 'game' | 'show' | 'pages' | 'chapters' | 'sessions' | 'focus';
export interface Goal extends Base {
  kind: 'goal';
  name: string;
  status: 'open' | 'paused' | 'done' | 'dropped';
  type: GoalType;
  why?: string;
  success?: string;
  area?: string;
  deadline?: Day;
  quarter?: 1 | 2 | 3 | 4;
  stages: Step[];
  target?: number;
  unit?: string;
  source?: GoalSource;
  /** Hábito, reserva ou dívida que mede a meta. */
  refId?: string;
  from: Day;
}
/** Histórico da meta: avanços à mão, como está indo e mudanças de rumo. */
export interface GoalLog extends Base { kind: 'goalLog'; goalId: string; date: Day; type: 'amount' | 'feel' | 'change'; value?: number; text?: string }
export type Sphere = 'study' | 'work';
export type TopicType = 'subject' | 'course' | 'skill' | 'job' | 'process';
/** Matéria, curso, habilidade, projeto profissional ou processo seletivo. */
export interface Topic extends Base { kind: 'topic'; sphere: Sphere; type: TopicType; name: string; status: 'open' | 'paused' | 'done'; stages: Step[]; link?: string; place?: string; note?: string }
/** Cartão de revisão: uma pergunta e a resposta. `box` conta os acertos seguidos. */
export interface Flash extends Base { kind: 'flash'; topicId: string; front: string; back: string; box: number; due: Day; last?: Day }
/** Item da coleção de K-pop: o que tem ou o que procura. Sem `member`, é do grupo todo. */
export interface Piece extends Base { kind: 'piece'; group: string; member?: string; title: string; type: 'album' | 'card' | 'other'; have: boolean; image?: string; wishId?: string }
export type MealTime = 'morning' | 'lunch' | 'snack' | 'dinner';
/** Algo que a pessoa comeu, com as palavras dela. A página saiu a pedido da Júlia: nada mais cria nem mostra, e o que existe fica guardado e vai no backup. */
export interface Meal extends Base { kind: 'meal'; text: string; date: Day; at: MealTime; image?: string; /** Calorias do que foi anotado, quando a pessoa quis saber. */ kcal?: number; /** Gramas ou mL. */ amount?: number; /** Outros valores em 100 g: proteína, carboidrato, gordura, fibra e sódio. */ per?: (number | null)[]; /** Contorno da comida na foto, em uma folha de 100 por 100. */ cut?: string; /** Pratinho e fundo desenhados. */ plate?: string; scene?: string }
export interface Win extends Base { kind: 'win'; sphere: Sphere; text: string; date: Day; topicId?: string }
export type Period = 'day' | 'week' | 'month' | 'quarter' | 'year';
export interface Review extends Base { kind: 'review'; period: Period; start: Day; text?: string; feel?: number; done?: boolean }
export type Reward = 'habit' | 'task' | 'stage' | 'focus' | 'project' | 'goal' | 'review' | 'hobby';
export interface WorkHours { days: number[]; start: string; end: string }
export interface Reminders {
  /** Há algum aparelho recebendo avisos. */
  on: boolean;
  summary: boolean; summaryAt: string;
  tasks: boolean; events: boolean; habits: boolean; dues: boolean; releases: boolean;
  /** Anotações com dia de voltar. */ notes: boolean;
  /** De quantas em quantas horas lembrar da água. 0 desliga. */ water: number;
  /** Minutos antes de um compromisso. */
  before: Exclude<Remind, 'off'>;
  /** Hora dos avisos de contas, prazos e estreias. */
  noticeAt: string;
  insist: boolean; every: number; times: number;
  quiet: boolean; from: string; to: string;
  /** Contas e repetições também durante o trabalho. */
  atWork: boolean;
  discreet: boolean; silent: boolean;
}
export type Palette = 'rosa' | 'baunilha' | 'lavanda' | 'ceu' | 'jardim' | 'perola' | 'gotico';
export type Backdrop = 'fitas' | 'liso' | 'poa' | 'xadrez';
export type Charm = 'tulipa' | 'laco' | 'coracao' | 'lua' | 'flor' | Emblem;
/** Símbolos da conta gótica. */
export type Emblem = 'morcego' | 'caveira' | 'rosa' | 'vela';
export interface Settings extends Base {
  kind: 'settings';
  name: string;
  theme: 'auto' | 'light' | 'dark';
  /** No tema automático, o botão da lua vale só até a próxima virada. */
  flip?: { dark: boolean; turn: string };
  text: 'normal' | 'large' | 'larger';
  contrast: 'soft' | 'strong';
  motion: boolean;
  ornaments: boolean;
  hidden: string[];
  order: string[];
  areas: string[];
  work?: WorkHours;
  /** Folgas e férias cadastradas, em que o horário fixo não vale. */
  daysOff?: { from: Day; to?: Day; name?: string }[];
  /** Recado que aparece no começo do próximo dia de trabalho. */
  workNote?: { text: string; at: string };
  /** O timer ligado agora: de quem é, em que dia e desde quando. */
  timer?: { of: string; key: string; date: Day; at: string };
  /** Sessão de foco em andamento, para o celular avisar quando o tempo acabar. */
  focusEnd?: { key: string; title: string; at: string };
  /** Listas de etapas para usar de novo. */
  packs?: { id: string; name: string; steps: string[] }[];
  /** Viagens: hábitos e rotinas da casa ficam em pausa nesses dias. */
  trips?: { from: Day; to: Day }[];
  /** Quanto quer gastar por mês com a wishlist, em centavos. */
  wishCap?: number;
  /** Quanto quer gastar por mês, no total. É opcional. */
  monthCap?: number;
  /** O que a pessoa escondeu da agenda. */
  agendaOff?: string[];
  /** Trabalha também nos feriados nacionais. */
  workHolidays?: boolean;
  showOverdue: boolean;
  showProgress: boolean;
  game: boolean;
  rewards: Record<Reward, number>;
  spend: string[];
  /** Limite por mês de cada categoria de gasto, em centavos. */
  budgets: Record<string, number>;
  welcomed?: boolean;
  /** Páginas opcionais que a pessoa ligou. */
  extra: string[];
  /** Nome do app no menu. */
  title?: string;
  /** K-pop: artistas que a pessoa não quer ver. Quem chegou por convite escreve os próprios grupos e utts, e só vê datas deles. */
  kpop?: { off?: string[]; groups?: string; utts?: string };
  /** O espaço das duas contas: o que abro para a outra pessoa e o que já vi. Tudo começa desligado. */
  us?: { on?: boolean; busy?: boolean; /** Mostrar à outra conta onde está no caminho das metas. */ walk?: boolean; quietAt?: string; seen?: string; plans?: string; unpinned?: string[]; /** Primeiros passos já feitos ou dispensados. */ first?: string[] };
  /** Outros assuntos com página de datas, no mesmo formato da de K-pop. */
  topics?: string[];
  shelves: string[];
  remind: Reminders;
  palette: Palette;
  backdrop: Backdrop;
  charm: Charm;
  /** Cor escolhida para cada área na agenda. */
  tones?: Record<string, number>;
  /** Categorias das anotações, com a cor de cada uma. */
  noteCats?: { name: string; tone: number }[];
  /** Dias que um desejo novo descansa antes da pergunta. 0 desliga. */
  rest?: number;
  /** Cartões da tela Hoje, na ordem. Sem isto, valem os do começo. */
  home?: Widget[];
  /** Os cartões do celular, com ordem e tamanho próprios (1 ou 2 colunas). */
  phoneHome?: Widget[];
  /** Quando cada tela foi arrumada pela última vez, para um aparelho não desfazer a arrumação do outro. */
  homeAt?: string; phoneHomeAt?: string;
  /** A pessoa tirou o cartão de água da tela Hoje. */
  noWater?: boolean;
}
export type WidgetType = 'start' | 'today' | 'care' | 'calendar' | 'next' | 'projects' | 'memo' | 'timer' | 'photo' | 'quote' | 'clock' | 'count' | 'sticker' | 'media' | 'goals' | 'wish' | 'money' | 'links' | 'kpop' | 'water' | 'house';
export interface Widget {
  id: string; type: WidgetType;
  /** Tamanho em colunas (1 a 4) e linhas (1 a 4). */
  w: number; h: number;
  /** Coluna em que a pessoa deixou (0 é a primeira). Sem isto, vai para o primeiro lugar livre. */
  x?: number;
  text?: string; date?: Day; tone?: number; sticker?: string;
  links?: { name: string; url: string }[];
}
export type Rec = Task | Occurrence | Habit | HabitLog | Project | CalEvent | Inbox | Note | Focus | DayState | Ledger | Settings | Photo
  | Money | MoneyOcc | CreditCard | Invoice | Debt | Jar | JarMove | Wish | Treat | Redeem | Media | MediaLog | Goal | GoalLog | Topic | Win | Review | Nudge | Bank | Flash | Piece | Meal;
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

/** Área dos compromissos dos artistas. Eles têm calendário próprio e não entram na agenda. */
export const KPOP = 'K-pop';
const TOPIC = 'Interesse: ';
export const topicArea = (topic?: string) => (topic ? TOPIC + topic : KPOP);
/** Datas de K-pop e de outros interesses têm página própria. */
export const isApart = (area?: string) => area === KPOP || !!area?.startsWith(TOPIC);
export const SETTINGS_ID = 'settings';
export const START: Day = '2027-01-01';
export const DEFAULT_SETTINGS: Settings = {
  kind: 'settings', id: SETTINGS_ID, createdAt: '', updatedAt: '',
  name: '', theme: 'auto', text: 'normal', contrast: 'soft', motion: true, ornaments: true,
  hidden: [], order: [],
  areas: ['Pessoal', 'Casa', 'Finanças', 'Trabalho', 'Bem-estar', 'Relacionamentos', 'Lazer'],
  showOverdue: false, showProgress: false, game: true,
  rewards: { habit: 5, task: 10, stage: 15, focus: 15, project: 100, goal: 200, review: 15, hobby: 0 },
  spend: ['Mercado', 'Casa', 'Transporte', 'Comida fora', 'Saúde', 'Lazer', 'Compras', 'Assinaturas'],
  budgets: {}, extra: [], shelves: [],
  remind: { on: false, summary: true, summaryAt: '06:00', tasks: true, events: true, habits: true, dues: true, releases: true, notes: true, water: 0, before: 30, noticeAt: '09:00', insist: true, every: 15, times: 6, quiet: true, from: '22:00', to: '06:00', atWork: true, discreet: false, silent: true },
  palette: 'rosa', backdrop: 'fitas', charm: 'tulipa',
};
export const settingsOf = (db: Db): Settings => { const s = get(db, 'settings', SETTINGS_ID); return { ...DEFAULT_SETTINGS, ...s, rewards: { ...DEFAULT_SETTINGS.rewards, ...s?.rewards }, remind: { ...DEFAULT_SETTINGS.remind, ...s?.remind } }; };
