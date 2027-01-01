import { describe, expect, it } from 'vitest';
import { allowed } from '../../functions/api/link';
import * as A from './actions';
import * as L from './link';
import type { Db, Rec, Wish } from './model';

const c = A.makeCtx(new Date('2027-01-10T12:00:00'));
const dbOf = (...r: Rec[]): Db => new Map(r.map((x) => [x.id, x]));

describe('endereço', () => {
  it('acha o link no meio do texto e tira o rastreio', () => {
    expect(L.findLink('Olha isso! https://loja.com.br/album-novo?utm_source=x&cor=2')).toBe('https://loja.com.br/album-novo?cor=2');
    expect(L.findLink('loja.com.br/vestido')).toBe('https://loja.com.br/vestido');
    for (const t of ['Persona 5', 'fone 3.5 mm', 'comprar no site.com amanhã', 'javascript:alert(1)']) expect(L.findLink(t)).toBeUndefined();
  });
  it('recebe do atalho com ou sem codificação', () => {
    expect(L.sharedLink('?link=https://a.com/p?id=1&cor=2', '#x')).toBe('https://a.com/p?id=1&cor=2#x');
    expect(L.sharedLink('?link=https%3A%2F%2Fa.com%2Fp%3Fid%3D1')).toBe('https://a.com/p?id=1');
    expect(L.sharedLink('?outra=1')).toBeUndefined();
  });
  it('recebe a página do botão de favoritos', () => {
    expect(L.arrived('?link=https%3A%2F%2Fa.com%2Fp%3Fx%3D1', `#pagina=${encodeURIComponent('<title>50% ção</title>')}`)).toEqual({ link: 'https://a.com/p?x=1', html: '<title>50% ção</title>' });
    expect(L.arrived('?link=https://a.com/p', '#pagina=%')).toEqual({ link: 'https://a.com/p' });
    expect(L.arrived('', '#pagina=x')).toBeUndefined();
  });
  it('tira o nome do endereço', () => {
    expect(L.titleFromLink('https://shopee.com.br/Caneca-de-Lacinho-Rosa-i.123.456')).toBe('Caneca de Lacinho Rosa');
    expect(L.titleFromLink('https://produto.mercadolivre.com.br/MLB-123456-luminaria-de-mesa-_JM')).toBe('Luminaria de mesa');
    expect(L.titleFromLink('https://www.amazon.com.br/Livro-Muito-Bom/dp/8535914846')).toBe('Livro Muito Bom');
    expect(L.titleFromLink('https://a.com/p/123')).toBeUndefined();
  });
  it('nome da loja', () => { expect(['https://loja.com.br/x', 'https://produto.lojinha.com.br/x', 'https://www.ktown4u.com/x', 'https://abc.jp/x', 'https://produto.mercadolivre.com.br/x'].map(L.storeName)).toEqual(['Loja', 'Lojinha', 'Ktown4u', 'Abc', 'Mercado Livre']); });
  it('o leitor só abre endereços públicos', () => {
    const ok = (u: string) => allowed(new URL(u), 'app.pages.dev');
    expect(ok('https://loja.com.br/x')).toBe(true);
    for (const u of ['http://127.0.0.1/', 'http://localhost/', 'http://[::1]/', 'http://2130706433/', 'https://loja.com:8443/', 'ftp://loja.com/', 'https://a:b@loja.com/', 'https://app.pages.dev/', 'http://x.internal/']) expect(ok(u)).toBe(false);
  });
});
describe('página da loja', () => {
  it('lê os dados do produto', () => {
    const html = `<title>x</title><script type="application/ld+json">{"@graph":[{"@type":"BreadcrumbList"},{"@type":"Product","name":"Caneca &amp; pires","image":["/i/a.jpg"],"offers":{"@type":"Offer","price":"1249.90","priceCurrency":"BRL"}}]}</script>`;
    expect(L.readPage(html, 'https://www.loja.com.br/p')).toEqual({ title: 'Caneca & pires', image: 'https://www.loja.com.br/i/a.jpg', store: 'Loja', cents: 124990 });
  });
  it('usa as etiquetas da página e não converte outra moeda', () => {
    const i = L.readPage(`<meta property="og:title" content="Mini Album | Weverse Shop"><meta content='https://cdn.x/a.png' property='og:image'><meta property="product:price:amount" content="18.50"><meta property="product:price:currency" content="USD">`, 'https://shop.weverse.io/a');
    expect(i).toMatchObject({ title: 'Mini Album', image: 'https://cdn.x/a.png', store: 'Weverse Shop' });
    expect(i.cents).toBeUndefined();
    expect(i.abroad).toMatch(/18,50/);
  });
  it('ignora página de verificação, dados quebrados e título só com o nome da loja', () => {
    expect(L.readPage('<title>Just a moment...</title>', 'https://a.com/x')).toEqual({});
    expect(L.readPage('<title>Shopee</title>', 'https://shopee.com.br/x')).toEqual({});
    expect(L.readPage('<script type="application/ld+json">{oi</script><title>Vaso azul</title>', 'https://a.com/x').title).toBe('Vaso azul');
  });
  it('na Amazon só vale o preço da caixa de compra', () => {
    const page = (x: string) => L.readPage(`<span id="productTitle"> Fone </span><span class="a-offscreen">R$ 23,78</span>${x}`, 'https://www.amazon.com.br/dp/1');
    expect(page('')).toEqual({ title: 'Fone', store: 'Amazon' });
    expect(page('<input type="hidden" name="items[0.base][customerVisiblePrice][amount]" value="1899.0">').cents).toBe(189900);
    expect(page('<div id="corePriceDisplay_desktop_feature_div"><span class="a-price priceToPay"><span class="a-offscreen"> </span><span>R$</span><span>1.899<span>,</span></span><span>05</span></span></div>').cents).toBe(189905);
  });
  it('entende os jeitos de escrever preço', () => {
    expect(['1.234,56', '1,234.56', '45.9', 45, 'R$ 1.299', '99,00', 'grátis', 0].map(L.priceCents)).toEqual([123456, 123456, 4590, 4500, 129900, 9900, undefined, undefined]);
  });
  it('adivinha o tipo só quando é claro', () => {
    expect(['Álbum novo com photocard', 'Vestido midi', 'Box de Livros', 'Tênis branco', 'Coisa bonita', 'Mesada'].map((t) => L.guessType(t))).toEqual(['K-pop', 'Roupas', 'Livros', 'Roupas', undefined, undefined]);
    expect(L.guessType('Ticket holder', 'https://shop.weverse.io/x')).toBe('K-pop');
  });
});
describe('desejo', () => {
  it('nunca troca o que a pessoa escreveu', () => {
    const w = A.newWish(c, 'Meu nome', { cents: 100, link: 'https://a.com/x' });
    expect(L.fillWish(w, { title: 'Da loja', cents: 999, store: 'A', photo: 'data:x' }, 'Item da A')).toEqual({ image: 'data:x', store: 'A' });
    expect(L.fillWish({ ...w, title: 'Item da A' }, { title: 'Caneca' }, 'Item da A')).toEqual({ title: 'Caneca', category: 'Casa' });
  });
  it('pergunta depois do descanso, um por vez, e pula o que já tem reserva', () => {
    const mk = (id: string, restUntil: string, f: Partial<Wish> = {}) => ({ ...A.newWish(c, id, { restUntil, ...f }), id });
    const a = mk('a', '2027-01-09'), b = mk('b', '2027-01-08'), later = mk('d', '2027-01-20'), got = mk('e', '2027-01-01', { status: 'got' });
    expect(L.askAgain(dbOf(a, b, later, got), c.today)?.id).toBe('b');
    expect(L.askAgain(dbOf(a, b, later, { ...c.base('j'), kind: 'jar', name: '', wishId: 'b' }), c.today)?.id).toBe('a');
    expect(L.askAgain(dbOf(later), c.today)).toBeUndefined();
    expect(L.isResting(later, c.today)).toBe(true);
    expect(L.restUntil('2027-01-10', 0)).toBeUndefined();
  });
});
