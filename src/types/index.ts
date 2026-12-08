// Tipos centrais do aplicativo. Todas as datas são strings ISO:
//  - ISODate: "AAAA-MM-DD"
//  - Time: "HH:mm" (24h)
//  - ISODateTime: "AAAA-MM-DDTHH:mm" (horário local)

export type ID = string;
export type ISODate = string;
export type Time = string;
export type ISODateTime = string;

export type Category = 'pessoal' | 'faculdade' | 'trabalho' | 'outra';
export type Priority = 'baixa' | 'media' | 'alta';
export type Attention = 'informativo' | 'importante' | 'urgente';
export type TaskKind = 'tarefa' | 'lembrete' | 'compromisso';
export type TaskStatus = 'pendente' | 'concluida' | 'cancelada';
export type AcademicType = 'trabalho' | 'atividade' | 'prova' | 'leitura' | 'entrega' | 'prazo' | 'apresentacao';

export type RecurrenceFreq = 'diaria' | 'dias_semana' | 'semanal' | 'mensal' | 'anual' | 'intervalo';
export interface Recurrence {
  freq: RecurrenceFreq;
  /** Para 'intervalo': a cada N dias. Para 'semanal': a cada N semanas. Para 'mensal': a cada N meses. */
  interval?: number;
  /** 0 = domingo ... 6 = sábado (para 'dias_semana') */
  weekdays?: number[];
  end?: { type: 'nunca' } | { type: 'data'; date: ISODate } | { type: 'vezes'; count: number };
}

export interface ReminderConfig {
  /** minutos antes do horário (0 = no horário) */
  offsets: number[];
  /** repetir o aviso depois de X minutos, se não houver confirmação */
  repeatMinutes?: number;
  attention: Attention;
}

export interface Subtask { id: ID; title: string; done: boolean }

export interface OccurrenceState {
  status: 'concluida' | 'cancelada' | 'movida';
  at?: string;
  movedTo?: ISODate;
}

export interface TaskPause { id: ID; from: ISODate; to: ISODate; label?: string }

export interface Task {
  id: ID;
  title: string;
  kind: TaskKind;
  date?: ISODate;
  time?: Time;
  category: Category;
  priority?: Priority;
  description?: string;
  subtasks: Subtask[];
  attachmentIds: ID[];
  recurrence?: Recurrence;
  /** Histórico por ocorrência (chave = data original da ocorrência) */
  occurrences?: Record<ISODate, OccurrenceState>;
  /** Períodos em que a rotina não acontece (feriado, férias). Datas inclusivas. */
  pauses?: TaskPause[];
  reminder?: ReminderConfig;
  estimateMin?: number;
  listId?: ID;
  subjectId?: ID;
  academicType?: AcademicType;
  eventId?: ID;
  status: TaskStatus;
  archived?: boolean;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
  demo?: boolean;
}

export interface TaskList { id: ID; name: string; area: Category; color?: string }

export interface Subject {
  id: ID;
  name: string;
  professor?: string;
  color: string;
  description?: string;
  info?: string;
  demo?: boolean;
}

export type NoteKind = 'nota' | 'lista' | 'ideia' | 'importante' | 'link';
export interface Note {
  id: ID;
  title: string;
  content: string;
  kind: NoteKind;
  url?: string;
  inbox: boolean;
  pinned?: boolean;
  subjectId?: ID;
  area?: Category;
  attachmentIds: ID[];
  createdAt: string;
  updatedAt: string;
  demo?: boolean;
}

export interface FileMeta {
  id: ID;
  name: string;
  type: string;
  size: number;
  createdAt: string;
  owner: { kind: 'task' | 'subject' | 'note' | 'exam' | 'pet' | 'medication' | 'event' | 'ticket' | 'trip' | 'lodging' | 'wish' | 'reading'; id: ID };
}

export interface ActivityEntry { id: ID; at: string; area: Category | 'shoyo' | 'financeiro' | 'shows'; text: string }

// ---------- Shoyo ----------
export interface PetProfile {
  name: string;
  species?: string;
  breed?: string;
  photoFileId?: ID;
  birthDate?: ISODate;
  importantInfo?: string;
  vet?: string;
  notes?: string;
}

export type MedSchedule =
  | { type: 'intervalo'; hours: number }
  | { type: 'dias_semana'; weekdays: number[] };

export interface DoseRecord {
  id: ID;
  /** índice da dose prevista (0, 1, 2...) */
  index: number;
  scheduledAt: ISODateTime;
  status: 'administrada' | 'nao_administrada';
  /** data e horário reais informados */
  givenAt?: ISODateTime;
  note?: string;
  recordedAt: string;
}

export interface Medication {
  id: ID;
  name: string;
  startDate: ISODate;
  firstTime: Time;
  /**
   * Quando o medicamento foi cadastrado com o tratamento já em andamento:
   * doses cujo horário já tinha passado nesse momento não pedem revisão.
   */
  trackedFrom?: ISODateTime;
  schedule: MedSchedule;
  /** total de administrações previstas (se não for contínuo) */
  totalDoses?: number;
  /** alternativa: duração em dias */
  durationDays?: number;
  continuous: boolean;
  dose?: string;
  unit?: string;
  route?: string;
  instructions?: string;
  endDate?: ISODate;
  notes?: string;
  prescriptionFileIds: ID[];
  doses: DoseRecord[];
  archived?: boolean;
  reminder?: ReminderConfig;
  demo?: boolean;
}

export interface VetVisit {
  id: ID;
  date: ISODate;
  time?: Time;
  clinic?: string;
  vet?: string;
  reason: string;
  notes?: string;
  returnDate?: ISODate;
  returnReminder?: boolean;
  demo?: boolean;
}

export type PreventiveType = 'vacina' | 'vermifugo' | 'antipulgas' | 'outro';
export interface Preventive {
  id: ID;
  type: PreventiveType;
  name: string;
  appliedDate: ISODate;
  nextDate?: ISODate;
  notes?: string;
  demo?: boolean;
}

export interface Exam {
  id: ID;
  name: string;
  date: ISODate;
  lab?: string;
  fileIds: ID[];
  notes?: string;
  demo?: boolean;
}

// ---------- Financeiro ----------
export interface Contact { id: ID; name: string; kind: 'pessoa' | 'instituicao'; note?: string; demo?: boolean }

export interface EventOrigin { eventId: ID; expenseId: ID }

export interface Bill {
  id: ID;
  description: string;
  amount: number; // em centavos
  contactId?: ID;
  dueDate: ISODate;
  category: string;
  status: 'pendente' | 'paga' | 'cancelada' | 'compensada';
  paidAt?: ISODate;
  paidAmount?: number;
  settlementId?: ID;
  origin?: EventOrigin;
  notes?: string;
  demo?: boolean;
}

export interface Receivable {
  id: ID;
  description: string;
  amount: number;
  contactId?: ID;
  expectedDate?: ISODate;
  status: 'pendente' | 'recebido' | 'cancelado' | 'compensado';
  receivedAt?: ISODate;
  notes?: string;
  settlementId?: ID;
  demo?: boolean;
}

export interface Settlement {
  id: ID;
  contactId: ID;
  createdAt: string;
  receivableIds: ID[];
  billIds: ID[];
  theyOwe: number;
  iOwe: number;
  net: number; // positivo = a pessoa me paga
  status: 'registrado' | 'quitado';
  settledAt?: ISODate;
  note?: string;
}

export interface BankAccount { id: ID; name: string; balance: number; updatedAt: string }

export interface CreditCard {
  id: ID;
  name: string;
  institution?: string;
  limit: number;
  closingDay: number;
  dueDay: number;
  color: string;
  demo?: boolean;
}

export interface CardPurchase {
  id: ID;
  cardId: ID;
  description: string;
  amount: number; // valor total
  date: ISODate;
  category: string;
  installments: number;
  origin?: EventOrigin;
  demo?: boolean;
}

export interface CardPayment {
  id: ID;
  cardId: ID;
  /** chave da fatura: AAAA-MM do mês de fechamento */
  invoiceKey: string;
  amount: number;
  date: ISODate;
}

// ---------- Shows & Viagens ----------
export type TicketStatus = 'nao_comprado' | 'planejado' | 'aguardando_pagamento' | 'comprado' | 'cancelado' | 'reembolsado';
export interface Ticket {
  status: TicketStatus;
  type?: string;
  sector?: string;
  batch?: string;
  price?: number;
  fees?: number;
  purchaseDate?: ISODate;
  platform?: string;
  orderCode?: string;
  link?: string;
  fileIds: ID[];
  qrText?: string;
}

export type TransportMode = 'onibus' | 'aviao' | 'carro' | 'trem' | 'carona' | 'app' | 'outro';
export interface TripLeg {
  id: ID;
  mode: TransportMode;
  from: string;
  to: string;
  departAt?: ISODateTime;
  arriveAt?: ISODateTime;
  boarding?: string;
  landing?: string;
  company?: string;
  bookingCode?: string;
  link?: string;
  fileIds: ID[];
}

export interface Trip {
  origin?: string;
  destination?: string;
  departDate?: ISODate;
  returnDate?: ISODate;
  legs: TripLeg[];
}

export type LodgingStatus = 'indefinida' | 'pesquisando' | 'planejada' | 'reservada' | 'gratuita' | 'casa_de_alguem' | 'cancelada';
export interface Lodging {
  status: LodgingStatus;
  name?: string;
  address?: string;
  link?: string;
  checkIn?: ISODate;
  checkOut?: ISODate;
  checkInTime?: Time;
  checkOutTime?: Time;
  contact?: string;
  bookingCode?: string;
  notes?: string;
  fileIds: ID[];
}

export type ExpenseCategory = 'ingresso' | 'transporte' | 'passagens' | 'hospedagem' | 'alimentacao' | 'transporte_local' | 'compras' | 'outros';
export type ExpenseStatus = 'planejado' | 'a_pagar' | 'parcial' | 'pago' | 'cancelado';
export type ExpenseFinanceMode = 'planejamento' | 'conta' | 'cartao' | 'pago';
export interface EventExpense {
  id: ID;
  category: ExpenseCategory;
  description: string;
  estimated: number;
  actual?: number;
  plannedPayDate?: ISODate;
  paidDate?: ISODate;
  paymentMethod?: string;
  cardId?: ID;
  installments?: number;
  status: ExpenseStatus;
  financeMode: ExpenseFinanceMode;
  linkedBillId?: ID;
  linkedPurchaseId?: ID;
}

export interface ChecklistItem {
  id: ID;
  text: string;
  group: string;
  done: boolean;
  date?: ISODate;
  reminder?: boolean;
  taskId?: ID;
}

export interface ItineraryItem {
  id: ID;
  date: ISODate;
  time?: Time;
  title: string;
  address?: string;
  link?: string;
  notes?: string;
  inCalendar?: boolean;
}

export interface PrepReminder { id: ID; daysBefore: number; text: string; enabled: boolean }

export interface ShowEvent {
  id: ID;
  name: string;
  date: ISODate;
  artist?: string;
  city?: string;
  venue?: string;
  address?: string;
  gatesTime?: Time;
  showTime?: Time;
  link?: string;
  notes?: string;
  posterFileId?: ID;
  color?: string;
  status: 'ativo' | 'concluido' | 'cancelado';
  ticket: Ticket;
  hasTrip: boolean;
  trip: Trip;
  lodging: Lodging;
  expenses: EventExpense[];
  checklist: ChecklistItem[];
  itinerary: ItineraryItem[];
  prepReminders: PrepReminder[];
  memories?: string;
  photoFileIds: ID[];
  createdAt: string;
  demo?: boolean;
}

// ---------- Notificações ----------
export interface NotificationState {
  status?: 'concluida' | 'dispensada';
  snoozeUntil?: ISODateTime;
  /** quando o navegador realmente exibiu a notificação do sistema */
  shownAt?: string;
  shownCount?: number;
  doneAt?: string;
}

// ---------- Configurações ----------
export interface Settings {
  theme: 'claro' | 'escuro' | 'sistema';
  accent: 'rosa' | 'lavanda' | 'salvia' | 'azul' | 'pessego';
  fontScale: number; // 0.9 .. 1.3
  reduceMotion: boolean;
  weekStartsOn: 0 | 1;
  calendarView: 'dia' | 'semana' | 'mes';
  essentialMode: boolean;
  sidebarCollapsed: boolean;
  notifications: {
    systemEnabled: boolean;
    defaultOffsets: number[];
    repeatMinutes: number;
    quietStart: Time;
    quietEnd: Time;
    quietEnabled: boolean;
    medsIgnoreQuiet: boolean;
  };
  onboardingDismissed?: boolean;
}

// ---------- Leituras ----------
export type ReadingKind = 'fanfic' | 'livro';
export type ReadingStatus = 'quero-ler' | 'lendo' | 'lido' | 'abandonado';
export interface ReadingItem {
  id: ID;
  kind: ReadingKind;
  title: string;
  url?: string;
  author?: string;
  /** fandom (fanfic) ou série/editora (livro) */
  fandom?: string;
  characters: string[];
  /** categorias criadas por você */
  categories: string[];
  coverFileId?: ID;
  moodboardFileIds: ID[];
  status: ReadingStatus;
  rating?: number;
  /** Resumo/sinopse (vem do link quando dá). */
  summary?: string;
  notes?: string;
  startedAt?: ISODate;
  finishedAt?: ISODate;
  createdAt: string;
  updatedAt: string;
  demo?: boolean;
}

// ---------- Wishlist ----------
export interface WishItem {
  id: ID;
  title: string;
  url?: string;
  /** foto guardada nos arquivos (preferida) */
  imageFileId?: ID;
  /** foto direto da loja, se não deu para guardar */
  imageUrl?: string;
  /** centavos */
  price?: number;
  store?: string;
  category: string;
  priority?: 'alta' | 'media' | 'baixa';
  notes?: string;
  status: 'quero' | 'comprado' | 'desisti';
  createdAt: string;
  /** tempo para pensar: perguntar de novo nesta data */
  thinkUntil?: ISODate;
  thinkDays?: number;
  /** respondeu "sim, ainda quero": não pergunta mais */
  confirmedAt?: string;
  purchasedAt?: ISODate;
  droppedAt?: ISODate;
  demo?: boolean;
}

export interface AppData {
  version: number;
  tasks: Task[];
  lists: TaskList[];
  subjects: Subject[];
  notes: Note[];
  files: FileMeta[];
  activity: ActivityEntry[];
  pet: PetProfile;
  medications: Medication[];
  visits: VetVisit[];
  preventives: Preventive[];
  exams: Exam[];
  contacts: Contact[];
  bills: Bill[];
  receivables: Receivable[];
  settlements: Settlement[];
  accounts: BankAccount[];
  cards: CreditCard[];
  purchases: CardPurchase[];
  cardPayments: CardPayment[];
  events: ShowEvent[];
  /** opcionais: dados salvos antes da wishlist existir não têm estes campos */
  wishlist?: WishItem[];
  wishCategories?: string[];
  readings?: ReadingItem[];
  readingCategories?: string[];
  notificationState: Record<string, NotificationState>;
  hasDemoData: boolean;
}
