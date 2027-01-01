import { expect, it } from 'vitest';
import env from '../../.env.production?raw';
import { PUBLIC_KEY } from '../../functions/api/musica';
import { easter, holidayOf, offOn, worksOn } from './folgas';

const work = { days: [1, 2, 3, 4, 5], start: '07:00', end: '14:00' };
it('feriado nacional não tem trabalho, a menos que a pessoa trabalhe neles', () => {
  expect([2026, 2027, 2028].map(easter)).toEqual(['2026-04-05', '2027-03-28', '2028-04-16']);
  expect(holidayOf('2027-03-26')).toBe('Sexta-feira Santa');
  expect(worksOn({ work }, '2027-01-01')).toBe(false);
  expect(worksOn({ work, workHolidays: true }, '2027-01-01')).toBe(true);
  expect(worksOn({ work }, '2027-01-04')).toBe(true);
  expect(worksOn({ work }, '2027-01-03')).toBe(false);
  expect(worksOn({}, '2027-01-04')).toBe(false);
});
it('folga cadastrada vale um dia ou um período', () => {
  const s = { work, daysOff: [{ from: '2027-02-08', to: '2027-02-10', name: 'Carnaval' }, { from: '2027-01-11' }] };
  expect(['2027-02-07', '2027-02-08', '2027-02-10', '2027-02-11', '2027-01-11'].map((d) => offOn(s, d))).toEqual([undefined, 'Carnaval', 'Carnaval', undefined, 'Folga']);
  expect(worksOn(s, '2027-02-09')).toBe(false);
});
it('o servidor usa a mesma chave pública do navegador', () => { expect(env).toContain(`VITE_SUPABASE_KEY=${PUBLIC_KEY}\n`); });
