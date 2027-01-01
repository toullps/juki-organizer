import { expect, it } from 'vitest';
import { idle, versionIn } from './fresh';

const page = (o: { dialog?: boolean; active?: string; values?: string[] }) => ({ querySelector: () => (o.dialog ? {} : null), activeElement: { tagName: o.active ?? 'BODY' }, querySelectorAll: () => (o.values ?? []).map((value) => ({ value })) }) as unknown as Document;
it('acha a versão na página', () => {
  expect(versionIn('<script type="module" crossorigin src="/assets/index-Dk_h-1.js"></script>')).toBe('/assets/index-Dk_h-1.js');
  expect(versionIn('<html></html>')).toBeUndefined();
});
it('só troca quando não há nada aberto nem escrito', () => {
  expect(idle(page({ values: [''] }), '/us')).toBe(true);
  expect(idle(page({ dialog: true }), '/us')).toBe(false);
  expect(idle(page({ active: 'TEXTAREA' }), '/us')).toBe(false);
  expect(idle(page({ values: ['', 'oi'] }), '/us')).toBe(false);
  expect(idle(page({}), '/foco')).toBe(false);
});
