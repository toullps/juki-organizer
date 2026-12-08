// Dados fictícios de demonstração. Todos marcados com `demo: true`.
// As datas são geradas em relação ao dia de hoje para a demonstração sempre fazer sentido.
import type { AppData, Task, ShowEvent, Medication, ChecklistItem } from '@/types';
import { addDays, addMonthKey, monthKey, nowISO, today, weekday } from '@/domain/dates';
import { defaultChecklist, defaultPrepReminders } from '@/domain/events';
import { currentInvoiceKey, dueDate, invoiceItems } from '@/domain/finance';

export const DATA_VERSION = 1;

export function emptyData(): AppData {
  return {
    version: DATA_VERSION,
    tasks: [], lists: [], subjects: [], notes: [], files: [], activity: [],
    pet: { name: 'Shoyo' },
    medications: [], visits: [], preventives: [], exams: [],
    contacts: [], bills: [], receivables: [], settlements: [], accounts: [{ id: 'conta-principal', name: 'Conta principal', balance: 0, updatedAt: new Date().toISOString() }],
    cards: [], purchases: [], cardPayments: [], events: [],
    notificationState: {}, hasDemoData: false,
  };
}

export function seedData(base: string = today()): AppData {
  const d = (n: number) => addDays(base, n);
  const ts = new Date().toISOString();
  const task = (t: Partial<Task> & { id: string; title: string }): Task => ({
    kind: 'tarefa', category: 'pessoal', subtasks: [], attachmentIds: [], status: 'pendente', createdAt: ts, updatedAt: ts, demo: true, ...t,
  });

  // Próxima segunda/quarta/sexta para exemplos de dias da semana
  const mk = monthKey(base);

  const tasks: Task[] = [
    // Hoje
    task({ id: 't1', title: 'Entregar resumo do capítulo 4', date: d(0), time: '18:00', category: 'faculdade', subjectId: 's1', academicType: 'entrega', priority: 'alta', estimateMin: 60, reminder: { offsets: [60, 15], attention: 'importante', repeatMinutes: 10 } }),
    task({ id: 't2', title: 'Responder e-mail do cliente sobre o relatório', date: d(0), time: '10:30', category: 'trabalho', listId: 'l1', priority: 'media', estimateMin: 20 }),
    task({ id: 't3', title: 'Comprar ração do Shoyo', date: d(0), category: 'pessoal', estimateMin: 30 }),
    task({ id: 't4', title: 'Reunião de alinhamento semanal', kind: 'compromisso', date: d(0), time: '14:00', category: 'trabalho', listId: 'l1', reminder: { offsets: [15], attention: 'informativo' } }),
    task({ id: 't5', title: 'Tomar água e alongar', kind: 'lembrete', date: d(-30), time: '16:00', category: 'pessoal', recurrence: { freq: 'diaria' }, reminder: { offsets: [0], attention: 'informativo' } }),
    // Recorrentes
    task({ id: 't6', title: 'Revisar a agenda da semana', date: d(-((weekday(base) + 7) % 7)), time: '09:00', category: 'pessoal', recurrence: { freq: 'semanal' } }),
    task({ id: 't7', title: 'Pagar aluguel', date: `${mk}-05`, category: 'pessoal', recurrence: { freq: 'mensal' }, priority: 'alta' }),
    task({ id: 't8', title: 'Academia', date: d(-14), time: '07:00', category: 'pessoal', recurrence: { freq: 'dias_semana', weekdays: [1, 3, 5] }, estimateMin: 60 }),
    // Amanhã / próximos dias
    task({ id: 't9', title: 'Prova de Estatística', kind: 'compromisso', date: d(1), time: '19:00', category: 'faculdade', subjectId: 's2', academicType: 'prova', priority: 'alta', reminder: { offsets: [1440, 60], attention: 'urgente', repeatMinutes: 10 } }),
    task({ id: 't10', title: 'Ler artigo sobre memória de trabalho', date: d(2), category: 'faculdade', subjectId: 's1', academicType: 'leitura', estimateMin: 45 }),
    task({ id: 't11', title: 'Enviar proposta revisada', date: d(3), time: '12:00', category: 'trabalho', listId: 'l2', priority: 'alta', subtasks: [
      { id: 'st1', title: 'Ajustar valores', done: true }, { id: 'st2', title: 'Revisar texto', done: false }, { id: 'st3', title: 'Enviar para aprovação', done: false },
    ] }),
    task({ id: 't12', title: 'Apresentação do trabalho em grupo', kind: 'compromisso', date: d(6), time: '20:00', category: 'faculdade', subjectId: 's3', academicType: 'apresentacao' }),
    task({ id: 't13', title: 'Consulta odontológica', kind: 'compromisso', date: d(4), time: '15:30', category: 'pessoal', reminder: { offsets: [1440, 60], attention: 'importante' } }),
    task({ id: 't14', title: 'Lista de exercícios 5', date: d(9), category: 'faculdade', subjectId: 's2', academicType: 'atividade' }),
    task({ id: 't15', title: 'Fechar planilha de horas do mês', date: d(12), category: 'trabalho', listId: 'l1' }),
    // Atrasadas (nunca apagadas)
    task({ id: 't16', title: 'Agendar renovação do RG', date: d(-3), category: 'pessoal' }),
    task({ id: 't17', title: 'Atualizar documentação do projeto', date: d(-2), category: 'trabalho', listId: 'l2' }),
    // Sem data / longo prazo
    task({ id: 't18', title: 'Organizar documentação da faculdade', category: 'faculdade', description: 'Juntar tudo que a secretaria pediu para o próximo semestre.', subtasks: [
      { id: 'st4', title: 'Separar documentos', done: true }, { id: 'st5', title: 'Conferir pendências', done: false }, { id: 'st6', title: 'Enviar documentação', done: false },
    ] }),
    task({ id: 't19', title: 'Pesquisar curso de inglês', category: 'pessoal' }),
    task({ id: 't20', title: 'Montar portfólio', category: 'trabalho', listId: 'l2', estimateMin: 240 }),
    // Concluídas e arquivadas
    task({ id: 't21', title: 'Matrícula nas disciplinas', date: d(-10), category: 'faculdade', status: 'concluida', completedAt: d(-10) + 'T11:00:00' }),
    task({ id: 't22', title: 'Enviar nota fiscal de novembro', date: d(-5), category: 'trabalho', listId: 'l1', status: 'concluida', completedAt: d(-5) + 'T09:20:00' }),
    task({ id: 't23', title: 'Trocar lâmpada do quarto', date: d(0), category: 'pessoal', status: 'concluida', completedAt: nowISO() + ':00' }),
    task({ id: 't24', title: 'Plano antigo de estudos', category: 'faculdade', archived: true }),
    task({ id: 't25', title: 'Trabalho final: entrega parcial', date: d(15), category: 'faculdade', subjectId: 's3', academicType: 'trabalho', priority: 'media' }),
    task({ id: 't26', title: 'Prazo para trancamento', date: d(20), category: 'faculdade', subjectId: 's1', academicType: 'prazo' }),
  ];

  const meds: Medication[] = [
    {
      id: 'med1', name: 'Antibiótico (exemplo)', startDate: d(-12), firstTime: '19:00', schedule: { type: 'intervalo', hours: 24 }, durationDays: 30, continuous: false,
      dose: '1', unit: 'comprimido', route: 'Oral', instructions: 'Dar junto com a refeição da noite, conforme receita. (Texto de exemplo.)', prescriptionFileIds: [], demo: true,
      reminder: { offsets: [0], attention: 'importante', repeatMinutes: 15 },
      doses: Array.from({ length: 12 }, (_, i) => i).filter((i) => i !== 9).map((i) => ({
        id: `dose1-${i}`, index: i, scheduledAt: `${d(-12 + i)}T19:00`, status: 'administrada' as const, givenAt: `${d(-12 + i)}T19:${i % 3 === 0 ? '05' : '15'}`, recordedAt: ts,
      })),
    },
    {
      id: 'med2', name: 'Anti-inflamatório (exemplo)', startDate: d(-3), firstTime: '19:00', schedule: { type: 'intervalo', hours: 48 }, totalDoses: 4, continuous: false,
      dose: '0,5', unit: 'ml', route: 'Injetável', instructions: 'Aplicação conforme orientação da clínica. (Texto de exemplo.)', prescriptionFileIds: [], demo: true,
      doses: [
        { id: 'dose2-0', index: 0, scheduledAt: `${d(-3)}T19:00`, status: 'administrada', givenAt: `${d(-3)}T19:20`, recordedAt: ts },
        { id: 'dose2-1', index: 1, scheduledAt: `${d(-1)}T19:00`, status: 'administrada', givenAt: `${d(-1)}T21:05`, note: 'Registrada com atraso (exemplo).', recordedAt: ts },
      ],
    },
    {
      id: 'med3', name: 'Suplemento articular (exemplo)', startDate: d(-20), firstTime: '08:00', schedule: { type: 'dias_semana', weekdays: [1, 3, 5] }, continuous: true,
      dose: '1', unit: 'sachê', route: 'Oral', prescriptionFileIds: [], demo: true, doses: [],
    },
  ];
  // marca as doses passadas do suplemento como administradas
  {
    const m = meds[2];
    let idx = 0;
    for (let i = 0; i <= 20; i++) {
      const day = d(-20 + i);
      if ([1, 3, 5].includes(weekday(day))) {
        if (day < base) m.doses.push({ id: `dose3-${idx}`, index: idx, scheduledAt: `${day}T08:00`, status: 'administrada', givenAt: `${day}T08:10`, recordedAt: ts });
        idx++;
      }
    }
  }

  const tripChecklist: ChecklistItem[] = defaultChecklist(true).map((c, i) => ({ ...c, done: i < 4 }));

  const events: ShowEvent[] = [
    {
      id: 'ev1', name: 'Turnê Aurora Boreal', artist: 'Banda Aurora (fictícia)', date: d(26), city: 'São Paulo', venue: 'Arena Exemplo', address: 'Av. Fictícia, 1000',
      gatesTime: '17:00', showTime: '20:30', link: 'https://exemplo.com/aurora', notes: 'Dados de exemplo.', color: '#D98EAE', status: 'ativo',
      ticket: { status: 'comprado', type: 'Inteira', sector: 'Pista', batch: '2º lote', price: 38000, fees: 5700, purchaseDate: d(-40), platform: 'Bilheteria Exemplo', orderCode: 'PED-0000-DEMO', fileIds: [], qrText: '' },
      hasTrip: true,
      trip: {
        origin: 'Curitiba', destination: 'São Paulo', departDate: d(25), returnDate: d(27),
        legs: [
          { id: 'leg1', mode: 'onibus', from: 'Curitiba', to: 'São Paulo', departAt: `${d(25)}T08:00`, arriveAt: `${d(25)}T14:00`, boarding: 'Rodoviária de Curitiba', landing: 'Terminal Tietê', company: 'Viação Exemplo', bookingCode: 'BUS-123', fileIds: [] },
          { id: 'leg2', mode: 'onibus', from: 'São Paulo', to: 'Curitiba', departAt: `${d(27)}T16:00`, arriveAt: `${d(27)}T22:00`, boarding: 'Terminal Tietê', landing: 'Rodoviária de Curitiba', company: 'Viação Exemplo', bookingCode: 'BUS-124', fileIds: [] },
        ],
      },
      lodging: { status: 'casa_de_alguem', name: 'Casa da prima Ana (exemplo)', address: 'Rua Exemplo, 45 · Vila Mariana', checkIn: d(25), checkOut: d(27), contact: '(11) 90000-0000', fileIds: [] },
      expenses: [
        { id: 'x1', category: 'ingresso', description: 'Ingresso pista', estimated: 43700, status: 'a_pagar', financeMode: 'cartao', linkedPurchaseId: 'p-ev1', cardId: 'card1', installments: 3 },
        { id: 'x2', category: 'passagens', description: 'Ônibus ida e volta', estimated: 32000, status: 'a_pagar', financeMode: 'conta', linkedBillId: 'b-ev1', plannedPayDate: d(10) },
        { id: 'x3', category: 'hospedagem', description: 'Casa da prima (sem custo)', estimated: 0, status: 'pago', financeMode: 'planejamento' },
        { id: 'x4', category: 'alimentacao', description: 'Alimentação (reserva)', estimated: 25000, status: 'planejado', financeMode: 'planejamento' },
        { id: 'x5', category: 'transporte_local', description: 'Metrô e aplicativo', estimated: 8000, status: 'planejado', financeMode: 'planejamento' },
      ],
      checklist: tripChecklist,
      itinerary: [
        { id: 'it1', date: d(25), time: '07:00', title: 'Saída de casa' },
        { id: 'it2', date: d(25), time: '08:00', title: 'Embarque', address: 'Rodoviária de Curitiba' },
        { id: 'it3', date: d(25), time: '14:00', title: 'Chegada a São Paulo' },
        { id: 'it4', date: d(25), time: '15:30', title: 'Chegada na casa da prima' },
        { id: 'it5', date: d(26), time: '17:00', title: 'Abertura dos portões', address: 'Arena Exemplo' },
        { id: 'it6', date: d(26), time: '20:30', title: 'Show', address: 'Arena Exemplo', inCalendar: true },
        { id: 'it7', date: d(27), time: '10:00', title: 'Passeio' },
        { id: 'it8', date: d(27), time: '12:00', title: 'Almoço' },
        { id: 'it9', date: d(27), time: '16:00', title: 'Retorno' },
      ],
      prepReminders: defaultPrepReminders(),
      photoFileIds: [], createdAt: ts, demo: true,
    },
    {
      id: 'ev2', name: 'Festival Ventania', artist: 'Vários artistas', date: d(65), city: 'Curitiba', venue: 'Parque Exemplo', color: '#B96F91', status: 'ativo',
      ticket: { status: 'planejado', fileIds: [], price: 29000 },
      hasTrip: false, trip: { legs: [] }, lodging: { status: 'indefinida', fileIds: [] },
      expenses: [{ id: 'x6', category: 'ingresso', description: 'Ingresso (previsão)', estimated: 29000, status: 'planejado', financeMode: 'planejamento', plannedPayDate: d(14) }],
      checklist: defaultChecklist(false), itinerary: [], prepReminders: defaultPrepReminders(), photoFileIds: [], createdAt: ts, demo: true,
    },
    {
      id: 'ev3', name: 'Show acústico Lua Nova', artist: 'Lua Nova (fictícia)', date: d(-48), city: 'Florianópolis', venue: 'Teatro Exemplo', color: '#E9B8CC', status: 'concluido',
      ticket: { status: 'comprado', price: 18000, fees: 2000, fileIds: [] },
      hasTrip: true, trip: { origin: 'Curitiba', destination: 'Florianópolis', departDate: d(-49), returnDate: d(-47), legs: [] },
      lodging: { status: 'reservada', name: 'Pousada Exemplo', fileIds: [] },
      expenses: [
        { id: 'x7', category: 'ingresso', description: 'Ingresso', estimated: 20000, actual: 20000, status: 'pago', financeMode: 'pago' },
        { id: 'x8', category: 'hospedagem', description: 'Pousada 2 noites', estimated: 30000, actual: 34000, status: 'pago', financeMode: 'pago' },
        { id: 'x9', category: 'transporte', description: 'Carona dividida', estimated: 10000, actual: 8000, status: 'pago', financeMode: 'pago' },
        { id: 'x10', category: 'alimentacao', description: 'Alimentação', estimated: 15000, actual: 19500, status: 'pago', financeMode: 'pago' },
      ],
      checklist: [], itinerary: [], prepReminders: [], memories: 'Show lindo, o teatro tinha uma acústica incrível. (Lembrança de exemplo.)', photoFileIds: [], createdAt: ts, demo: true,
    },
  ];

  const data: AppData = {
    version: DATA_VERSION,
    hasDemoData: true,
    readingCategories: ['AU', 'Slow burn', 'Fluff'],
    readings: [
      { id: 'rd1', kind: 'fanfic', title: 'Fanfic de exemplo: Café às sete', author: 'autora fictícia', fandom: 'Fandom de exemplo', characters: ['Personagem A', 'Personagem B'], categories: ['AU', 'Fluff'], moodboardFileIds: [], status: 'lendo', rating: 4, startedAt: d(-5), notes: 'Parei no capítulo 12. (Exemplo.)', createdAt: ts, updatedAt: ts, demo: true },
      { id: 'rd2', kind: 'livro', title: 'Livro de exemplo', author: 'autor fictício', characters: ['Protagonista'], categories: ['Slow burn'], moodboardFileIds: [], status: 'lido', rating: 5, finishedAt: d(-20), createdAt: ts, updatedAt: ts, demo: true },
    ],
    wishCategories: ['Coleção', 'Roupas', 'Casa', 'Tech', 'Beleza', 'Livros', 'Presentes', 'Outros'],
    wishlist: [
      { id: 'w1', title: 'Figure de coleção (exemplo)', category: 'Coleção', price: 34990, store: 'loja exemplo', priority: 'alta', status: 'quero', createdAt: ts, thinkDays: 10, thinkUntil: d(4), demo: true },
      { id: 'w2', title: 'Luminária de mesa (exemplo)', category: 'Casa', price: 12990, store: 'loja exemplo', priority: 'media', status: 'quero', createdAt: ts, thinkDays: 20, thinkUntil: d(-1), demo: true },
      { id: 'w3', title: 'Fone sem fio (exemplo)', category: 'Tech', price: 49900, priority: 'baixa', status: 'quero', createdAt: ts, confirmedAt: ts, demo: true },
      { id: 'w4', title: 'Hidratante (exemplo)', category: 'Beleza', price: 5990, status: 'comprado', purchasedAt: d(-3), createdAt: ts, demo: true },
    ],
    tasks,
    lists: [
      { id: 'l1', name: 'Rotina do escritório', area: 'trabalho' },
      { id: 'l2', name: 'Projeto Site Novo', area: 'trabalho' },
      { id: 'l3', name: 'Casa', area: 'pessoal' },
    ],
    subjects: [
      { id: 's1', name: 'Psicologia Cognitiva', professor: 'Profa. Helena Duarte', color: '#D98EAE', description: 'Atenção, memória e funções executivas.', info: 'Provas sempre às quintas. Trabalhos pelo portal do aluno.', demo: true },
      { id: 's2', name: 'Estatística Aplicada', professor: 'Prof. Ricardo Lima', color: '#8FA8D9', description: 'Probabilidade e inferência.', info: 'Pode usar calculadora na prova. Lista de exercícios vale 20% da nota.', demo: true },
      { id: 's3', name: 'Metodologia de Pesquisa', professor: 'Profa. Marina Costa', color: '#9CC5A1', info: 'Trabalho final em grupo de 4 pessoas.', demo: true },
    ],
    notes: [
      { id: 'n1', title: 'Ideias para o trabalho final', content: '# Possíveis temas\n- Rotinas visuais e memória\n- Uso de lembretes no celular\n\nConversar com o grupo na quinta.', kind: 'ideia', inbox: false, subjectId: 's3', attachmentIds: [], createdAt: d(-6) + 'T10:00', updatedAt: d(-6) + 'T10:00', demo: true },
      { id: 'n2', title: 'Aula 12: memória de trabalho', content: '# Resumo\n- Capacidade limitada\n- Modelo de Baddeley\n- Relação com atenção\n\n## Para revisar\n- Exemplos do slide 14', kind: 'nota', inbox: false, subjectId: 's1', attachmentIds: [], createdAt: d(-2) + 'T21:00', updatedAt: d(-2) + 'T21:00', demo: true },
      { id: 'n3', title: 'Comprar presente da mãe', content: 'Ela comentou de um livro de receitas.', kind: 'lista', inbox: true, attachmentIds: [], createdAt: d(-1) + 'T18:00', updatedAt: d(-1) + 'T18:00', demo: true },
      { id: 'n4', title: 'Senha do Wi-Fi da faculdade fica no mural do bloco B', content: '', kind: 'importante', inbox: true, attachmentIds: [], createdAt: d(-4) + 'T08:00', updatedAt: d(-4) + 'T08:00', demo: true },
      { id: 'n5', title: 'Vídeo sobre organização com TDAH', content: 'Assistir com calma no fim de semana.', kind: 'link', url: 'https://exemplo.com/video', inbox: true, attachmentIds: [], createdAt: d(0) + 'T07:30', updatedAt: d(0) + 'T07:30', demo: true },
      { id: 'n6', title: 'Pauta da reunião', content: '- Prazos do site\n- Revisão do orçamento\n- Próximos passos', kind: 'nota', inbox: false, area: 'trabalho', attachmentIds: [], createdAt: d(-1) + 'T09:00', updatedAt: d(-1) + 'T09:00', demo: true },
    ],
    files: [],
    activity: [
      { id: 'a1', at: d(-5) + 'T09:20', area: 'trabalho', text: 'Concluiu "Enviar nota fiscal de novembro"' },
      { id: 'a2', at: d(-3) + 'T15:00', area: 'trabalho', text: 'Criou "Enviar proposta revisada"' },
      { id: 'a3', at: d(-1) + 'T11:00', area: 'trabalho', text: 'Concluiu a subtarefa "Ajustar valores"' },
    ],
    pet: {
      name: 'Shoyo', species: 'Cachorro', breed: 'Vira-lata caramelo', birthDate: '2021-03-14',
      importantInfo: 'Alergia a frango (exemplo). Fica ansioso no carro.', vet: 'Dra. Paula Mendes · Clínica Patinhas (fictícia)', notes: 'Perfil de demonstração.',
    },
    medications: meds,
    visits: [
      { id: 'v1', date: d(-12), time: '10:00', clinic: 'Clínica Patinhas (fictícia)', vet: 'Dra. Paula Mendes', reason: 'Infecção de pele', notes: 'Iniciado antibiótico por 30 dias. (Exemplo.)', returnDate: d(18), returnReminder: true, demo: true },
      { id: 'v2', date: d(-90), time: '15:00', clinic: 'Clínica Patinhas (fictícia)', vet: 'Dra. Paula Mendes', reason: 'Check-up anual', notes: 'Tudo bem. Solicitado hemograma.', demo: true },
      { id: 'v3', date: d(9), time: '09:30', clinic: 'Clínica Patinhas (fictícia)', vet: 'Dra. Paula Mendes', reason: 'Avaliação do anti-inflamatório', demo: true },
    ],
    preventives: [
      { id: 'pv1', type: 'vacina', name: 'V10', appliedDate: d(-300), nextDate: d(65), notes: 'Data definida pela veterinária.', demo: true },
      { id: 'pv2', type: 'vacina', name: 'Antirrábica', appliedDate: d(-300), nextDate: d(65), demo: true },
      { id: 'pv3', type: 'vermifugo', name: 'Vermífugo', appliedDate: d(-85), nextDate: d(5), demo: true },
      { id: 'pv4', type: 'antipulgas', name: 'Antipulgas', appliedDate: d(-25), nextDate: d(3), demo: true },
      { id: 'pv5', type: 'vermifugo', name: 'Vermífugo', appliedDate: d(-175), nextDate: d(-85), demo: true },
    ],
    exams: [
      { id: 'e1', name: 'Hemograma', date: d(-88), lab: 'Laboratório VetLab (fictício)', fileIds: [], notes: 'Sem alterações. (Exemplo.)', demo: true },
      { id: 'e2', name: 'Bioquímica', date: d(-88), lab: 'Laboratório VetLab (fictício)', fileIds: [], notes: 'Função renal normal.', demo: true },
      { id: 'e3', name: 'Raspado de pele', date: d(-12), lab: 'Clínica Patinhas (fictícia)', fileIds: [], notes: 'Resultado motivou o tratamento atual.', demo: true },
      { id: 'e4', name: 'Ultrassonografia abdominal', date: d(-400), lab: 'Imagem Pet (fictícia)', fileIds: [], demo: true },
    ],
    contacts: [
      { id: 'c1', name: 'Pai', kind: 'pessoa', demo: true },
      { id: 'c2', name: 'Mãe', kind: 'pessoa', demo: true },
      { id: 'c3', name: 'Universidade Exemplo', kind: 'instituicao', demo: true },
      { id: 'c4', name: 'Empresa Exemplo Ltda.', kind: 'instituicao', demo: true },
      { id: 'c5', name: 'Banco Exemplo', kind: 'instituicao', demo: true },
      { id: 'c6', name: 'Bia (amiga)', kind: 'pessoa', demo: true },
      { id: 'c7', name: 'Viação Exemplo', kind: 'instituicao', demo: true },
    ],
    bills: [
      { id: 'b1', description: 'Mensalidade da faculdade', amount: 98000, contactId: 'c3', dueDate: d(3), category: 'Faculdade', status: 'pendente', demo: true },
      { id: 'b2', description: 'Conta de luz', amount: 18790, dueDate: d(-2), category: 'Moradia', status: 'pendente', demo: true },
      { id: 'b3', description: 'Internet', amount: 9990, dueDate: d(8), category: 'Moradia', status: 'pendente', demo: true },
      { id: 'b4', description: 'Outra despesa', amount: 5000, contactId: 'c1', dueDate: d(5), category: 'Outros', status: 'pendente', notes: 'Exemplo de acerto do enunciado.', demo: true },
      { id: 'b5', description: 'Parte do presente da vó', amount: 4500, contactId: 'c2', dueDate: d(6), category: 'Outros', status: 'pendente', demo: true },
      { id: 'b6', description: 'Aluguel', amount: 120000, dueDate: d(-2), category: 'Moradia', status: 'paga', paidAt: d(-3), demo: true },
      { id: 'b7', description: 'Mensalidade da faculdade (nov.)', amount: 98000, contactId: 'c3', dueDate: d(-27), category: 'Faculdade', status: 'paga', paidAt: d(-28), demo: true },
      { id: 'b8', description: 'Consulta veterinária', amount: 22000, dueDate: d(-12), category: 'Shoyo', status: 'paga', paidAt: d(-12), demo: true },
      { id: 'b-ev1', description: 'Passagens de ônibus · Turnê Aurora Boreal', amount: 32000, contactId: 'c7', dueDate: d(10), category: 'Shows e viagens', status: 'pendente', origin: { eventId: 'ev1', expenseId: 'x2' }, demo: true },
      { id: 'b9', description: 'Ingresso do cinema (Bia pagou)', amount: 3200, contactId: 'c6', dueDate: d(-6), category: 'Lazer', status: 'pendente', demo: true },
    ],
    receivables: [
      { id: 'r1', description: 'Compra de material', amount: 15000, contactId: 'c1', expectedDate: d(5), status: 'pendente', demo: true },
      { id: 'r2', description: 'Despesa veterinária', amount: 8000, contactId: 'c1', expectedDate: d(5), status: 'pendente', demo: true },
      { id: 'r3', description: 'Salário (estágio)', amount: 180000, contactId: 'c4', expectedDate: d(23), status: 'pendente', demo: true },
      { id: 'r4', description: 'Mercado dividido', amount: 6400, contactId: 'c2', expectedDate: d(2), status: 'pendente', demo: true },
      { id: 'r5', description: 'Salário (estágio) nov.', amount: 180000, contactId: 'c4', expectedDate: d(-7), status: 'recebido', receivedAt: d(-7), demo: true },
      { id: 'r6', description: 'Lanche (Bia)', amount: 2500, contactId: 'c6', expectedDate: d(-6), status: 'pendente', demo: true },
    ],
    settlements: [],
    accounts: [{ id: 'conta-principal', name: 'Conta corrente (exemplo)', balance: 243550, updatedAt: ts }],
    cards: [
      { id: 'card1', name: 'Cartão Rosa', institution: 'Banco Exemplo', limit: 500000, closingDay: 3, dueDay: 10, color: '#D98EAE', demo: true },
      { id: 'card2', name: 'Cartão Grafite', institution: 'Fintech Exemplo', limit: 250000, closingDay: 25, dueDay: 5, color: '#4A4250', demo: true },
    ],
    purchases: [
      { id: 'p1', cardId: 'card1', description: 'Notebook (exemplo)', amount: 360000, date: d(-70), category: 'Faculdade', installments: 10, demo: true },
      { id: 'p2', cardId: 'card1', description: 'Mercado', amount: 28745, date: d(-8), category: 'Alimentação', installments: 1, demo: true },
      { id: 'p3', cardId: 'card1', description: 'Farmácia', amount: 6490, date: d(-1), category: 'Saúde', installments: 1, demo: true },
      { id: 'p4', cardId: 'card1', description: 'Ração do Shoyo', amount: 21990, date: d(-15), category: 'Shoyo', installments: 2, demo: true },
      { id: 'p-ev1', cardId: 'card1', description: 'Ingresso · Turnê Aurora Boreal', amount: 43700, date: d(-40), category: 'Shows e viagens', installments: 3, origin: { eventId: 'ev1', expenseId: 'x1' }, demo: true },
      { id: 'p5', cardId: 'card2', description: 'Streaming', amount: 3990, date: d(-12), category: 'Assinaturas', installments: 1, demo: true },
      { id: 'p6', cardId: 'card2', description: 'Livros da faculdade', amount: 18900, date: d(-4), category: 'Faculdade', installments: 3, demo: true },
      { id: 'p7', cardId: 'card2', description: 'Restaurante', amount: 8650, date: d(-2), category: 'Alimentação', installments: 1, demo: true },
    ],
    cardPayments: [],
    events,
    notificationState: {},
  };
  // Faturas já vencidas aparecem como pagas (exemplo de pagamento integral)
  for (const card of data.cards) {
    for (const [key, items] of invoiceItems(card, data.purchases)) {
      const due = dueDate(card, key);
      if (due < base) data.cardPayments.push({ id: `cp-${card.id}-${key}`, cardId: card.id, invoiceKey: key, amount: items.reduce((s, i) => s + i.amount, 0), date: due });
    }
  }
  // Exemplo de pagamento parcial na fatura fechada mais recente do Cartão Grafite
  const g = data.cards[1];
  const closedKey = addMonthKey(currentInvoiceKey(g, base), -1);
  if (dueDate(g, closedKey) >= base) data.cardPayments.push({ id: 'cp-parcial', cardId: g.id, invoiceKey: closedKey, amount: 3000, date: d(-1) });
  return data;
}
