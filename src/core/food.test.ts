import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet } from '../../functions/api/comida';
import taco from '../data/taco.json';
import { amountOf, findFood, goodCode, kcalOf, readProduct } from './food';
import { sumKcal } from './meals';
import type { Meal } from './model';

const T = taco as [string, number][], first = (q: string) => findFood(T, q)[0]?.name;
describe('calorias', () => {
  it('acha do jeito que se fala', () => {
    expect(first('arroz')).toMatch(/^Arroz.*cozido/); expect(first('pão francês')).toBe('Pão, trigo, francês'); expect(first('ovo cozido')).toMatch(/^Ovo.*cozido/);
    expect(first('bananas')).toMatch(/^Banana/); expect(first('frango grelhado')).toMatch(/^Frango.*grelhad/); expect(findFood(T, 'x')).toEqual([]); expect(findFood(T, 'de')).toEqual([]);
  });
  it('faz a conta pela quantidade', () => { expect(kcalOf({ name: '', kcal: 128, from: 'taco' }, 150)).toBe(192); expect(['1,5', '', '-2', 'abc', '9999'].map((t) => amountOf(t))).toEqual([1.5, undefined, undefined, undefined, undefined]); });
  it('soma só o que tem valor', () => expect(sumKcal([{ kcal: 100 }, { kcal: 0 }, {}] as Meal[])).toEqual({ kcal: 100, known: 2, missing: 1 }));
  it('lê o produto e recusa o que não faz sentido', () => {
    expect(readProduct({ product_name: 'Biscoito', brands: 'Marca X,Y', serving_quantity: '30', nutriments: { 'energy-kcal_100g': 480.4 } })).toEqual({ name: 'Biscoito, Marca X', kcal: 480, serving: 30, from: 'off' });
    expect(readProduct({ product_name: 'Suco', nutriments: { energy_100g: 418.4 } })?.kcal).toBe(100);
    expect([readProduct({ product_name: 'A', nutriments: { 'energy-kcal_100g': 2000 } }), readProduct({ product_name: 'A', nutriments: {} }), readProduct({ nutriments: { 'energy-kcal_100g': 10 } }), readProduct(null)]).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('confere o dígito do código', () => expect(['7891000100103', '7891000100104', '96385074', '123'].map(goodCode)).toEqual([true, false, true, false]));
});
describe('busca de produtos', () => {
  afterEach(() => vi.unstubAllGlobals());
  const ask = (q: string, site = 'same-origin') => { const request = new Request(`https://x.pages.dev/api/comida?${q}`); return onRequestGet({ request: { url: request.url, headers: { get: (n: string) => (n === 'sec-fetch-site' ? site : null) } } as unknown as Request }); };
  it('só atende o app e só manda o código', async () => {
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => { seen.push(u); return new Response(JSON.stringify({ product: { product_name: 'Aveia', nutriments: { 'energy-kcal_100g': 394 } } })); });
    expect((await ask('codigo=7891000100103', 'cross-site')).status).toBe(403); expect((await ask('codigo=../x')).status).toBe(400); expect(seen).toEqual([]);
    expect(await (await ask('codigo=7891000100103')).json()).toEqual({ list: [{ name: 'Aveia', kcal: 394, from: 'off' }] });
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 })); expect(await (await ask('codigo=7891000100103')).json()).toEqual({ list: [] });
    vi.stubGlobal('fetch', async () => { throw new Error(); }); expect((await ask('q=aveia')).status).toBe(502);
  });
});
