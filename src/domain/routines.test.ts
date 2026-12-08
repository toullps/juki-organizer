import { describe, expect, it } from 'vitest';
import type { AppData, Task } from '@/types';
import { expandTasks, nextOccurrence } from './recurrence';
import { instancesForView } from '@/state/selectors';
import { addPause, cancelInstance, restoreOccurrence } from '@/state/actions';
import { emptyData } from '@/data/seed';

const trabalho = (p: Partial<Task> = {}): Task => ({
  id: 'w', title: 'Trabalho', kind: 'compromisso', date: '2026-12-01', time: '08:00', category: 'trabalho', subtasks: [], attachmentIds: [],
  recurrence: { freq: 'dias_semana', weekdays: [1, 2, 3, 4, 5] }, status: 'pendente', createdAt: '', updatedAt: '', ...p,
});
const simples: Task = { id: 's', title: 'Relatório', kind: 'tarefa', date: '2026-12-10', category: 'trabalho', subtasks: [], attachmentIds: [], status: 'pendente', createdAt: '', updatedAt: '' };

describe('Rotinas: feriados e férias', () => {
  it('pular um dia e voltar', () => {
    const d = { ...emptyData(), tasks: [trabalho()] } as AppData;
    cancelInstance(d, 'w', '2026-12-08');
    expect(instancesForView(d, 'hoje', '2026-12-08')).toHaveLength(0);
    restoreOccurrence(d, 'w', '2026-12-08');
    expect(instancesForView(d, 'hoje', '2026-12-08')).toHaveLength(1);
  });
  it('férias somem do calendário e da próxima ocorrência', () => {
    const d = { ...emptyData(), tasks: [trabalho()] } as AppData;
    addPause(d, 'w', '2026-12-21', '2027-01-08', 'Férias');
    const days = expandTasks(d.tasks, '2026-12-14', '2027-01-15').map((i) => i.date);
    expect(days.some((x) => x! >= '2026-12-21' && x! <= '2027-01-08')).toBe(false);
    expect(days).toContain('2026-12-18');
    expect(days).toContain('2027-01-11');
    expect(nextOccurrence(d.tasks[0], '2026-12-19')).toBe('2027-01-11');
  });
});

describe('Rotinas: só a próxima nas listas de próximos', () => {
  it('"Próximos dias" mostra uma ocorrência da rotina e todas as tarefas simples', () => {
    const d = { ...emptyData(), tasks: [trabalho(), simples] } as AppData;
    const list = instancesForView(d, 'proximos', '2026-12-08');
    expect(list.filter((i) => i.task.id === 'w').map((i) => i.date)).toEqual(['2026-12-09']);
    expect(list.some((i) => i.task.id === 's')).toBe(true);
  });
});
