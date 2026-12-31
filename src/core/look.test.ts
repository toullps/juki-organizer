import { expect, it } from 'vitest';
import { menuOf, modulesOf, MODULES, raise } from '../app/modules';
import { DEFAULT_SETTINGS, type Settings } from './model';
import { flipTheme, isDark } from './themes';

const D = '2027-01-20', N = '2027-01-21';
it('no automático, a lua vale só até a próxima virada', () => {
  let s: Settings = { ...DEFAULT_SETTINGS, ...flipTheme(DEFAULT_SETTINGS, D, '15:00') };
  expect([s.theme, isDark(s, D, '17:59'), isDark(s, D, '18:00'), isDark(s, N, '15:00')]).toEqual(['auto', true, true, false]);
  s = { ...DEFAULT_SETTINGS, ...flipTheme(DEFAULT_SETTINGS, D, '23:00') };
  expect([isDark(s, D, '23:30'), isDark(s, N, '02:00'), isDark(s, N, '07:00'), isDark(s, N, '19:00')]).toEqual([false, false, false, true]);
  expect(flipTheme(s, N, '01:00')).toEqual({ flip: undefined });
});
it('no tema fixo, a lua troca o fixo', () => { expect(flipTheme({ ...DEFAULT_SETTINGS, theme: 'dark' }, D, '15:00')).toEqual({ theme: 'light' }); });
it('subir muda sempre o menu, dentro do grupo, pulando as desligadas', () => {
  const s = { ...DEFAULT_SETTINGS, hidden: ['habitos'] };
  for (const g of menuOf(s)) for (const m of g.on.slice(1)) {
    const before = modulesOf(s).map((x) => x.id), after = modulesOf({ ...s, ...raise(m, s) }).map((x) => x.id);
    expect(after.indexOf(m.id)).toBe(before.indexOf(m.id) - 1);
  }
  expect(raise(MODULES.find((m) => m.id === 'casa')!, s)).toEqual({});
});
it('sem XP e pontos, a loja fica fora do menu', () => { expect(modulesOf({ ...DEFAULT_SETTINGS, game: false }).some((m) => m.id === 'loja')).toBe(false); });
