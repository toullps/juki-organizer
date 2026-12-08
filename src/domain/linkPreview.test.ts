import { describe, expect, it } from 'vitest';
import { isAo3, parseAo3, parsePreview, priceToCents } from '../../supabase/functions/link-preview/index';

describe('Wishlist: dados do link', () => {
  it('JSON-LD de produto (Mercado Livre, Magalu, etc.)', () => {
    const html = `<html><head><title>Ignorar</title>
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Funko Pop Shoyo","image":["https://http2.mlstatic.com/foto.jpg"],"offers":{"@type":"Offer","price":"189.90","priceCurrency":"BRL"}}</script>
      <meta property="og:site_name" content="Mercado Livre"></head></html>`;
    expect(parsePreview(html, 'https://produto.mercadolivre.com.br/MLB-1')).toMatchObject({ title: 'Funko Pop Shoyo', image: 'https://http2.mlstatic.com/foto.jpg', price: 18990, currency: 'BRL', site: 'Mercado Livre' });
  });

  it('@graph e AggregateOffer com lowPrice', () => {
    const html = `<script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":["Product"],"name":"Fone","image":{"url":"/img/fone.png"},"offers":[{"@type":"AggregateOffer","lowPrice":1299.9}]}]}</script>`;
    expect(parsePreview(html, 'https://loja.com.br/p/1')).toMatchObject({ title: 'Fone', image: 'https://loja.com.br/img/fone.png', price: 129990 });
  });

  it('só Open Graph e meta de preço', () => {
    const html = `<meta property="og:title" content="Vestido floral &amp; leve"><meta content="https://cdn.loja.com/v.webp" property="og:image"><meta property="product:price:amount" content="249,90"><meta property="product:price:currency" content="BRL">`;
    expect(parsePreview(html, 'https://www.lojinha.com.br/vestido')).toMatchObject({ title: 'Vestido floral & leve', image: 'https://cdn.loja.com/v.webp', price: 24990, site: 'lojinha.com.br' });
  });

  it('Amazon (a-offscreen) e página sem preço', () => {
    expect(parsePreview('<title>Kindle</title><span class="a-offscreen">R$ 1.099,00</span>', 'https://www.amazon.com.br/dp/X').price).toBe(109900);
    const none = parsePreview('<title>Blog</title>', 'https://site.com/x');
    expect(none.price).toBeUndefined();
    expect(none.title).toBe('Blog');
  });

  it('formatos de preço', () => {
    expect(priceToCents('1.299,90')).toBe(129990);
    expect(priceToCents('1,299.90')).toBe(129990);
    expect(priceToCents('2.500')).toBe(250000);
    expect(priceToCents('99')).toBe(9900);
    expect(priceToCents(10.5)).toBe(1050);
    expect(priceToCents('grátis')).toBeUndefined();
  });
});

describe('Leituras: fanfic do AO3', () => {
  const html = `<html><head><title>Sol de inverno - Chapter 1 - autora_x - Haikyuu!! [Archive of Our Own]</title></head><body>
  <dl class="work meta group">
    <dt class="rating tags">Rating:</dt>
    <dd class="rating tags"><ul class="commas"><li><a class="tag" href="/tags/Teen/works">Teen And Up Audiences</a></li></ul></dd>
    <dt class="fandom tags">Fandom:</dt>
    <dd class="fandom tags"><ul class="commas"><li><a class="tag" href="/tags/Haikyuu!!/works">Haikyuu!!</a></li></ul></dd>
    <dt class="relationship tags">Relationship:</dt>
    <dd class="relationship tags"><ul class="commas"><li><a class="tag" href="/tags/x/works">Hinata Shouyou/Kageyama Tobio</a></li></ul></dd>
    <dt class="character tags">Characters:</dt>
    <dd class="character tags"><ul class="commas">
      <li><a class="tag" href="/tags/a/works">Hinata Shouyou</a></li>
      <li><a class="tag" href="/tags/b/works">Kageyama Tobio</a></li>
      <li><a class="tag" href="/tags/c/works">Sawamura Daichi &amp; co</a></li>
    </ul></dd>
    <dt class="freeform tags">Additional Tags:</dt>
    <dd class="freeform tags"><ul class="commas"><li><a class="tag" href="/tags/d/works">Slow Burn</a></li><li><a class="tag" href="/tags/e/works">Fluff</a></li></ul></dd>
    <dd class="stats"><dl class="stats"><dt class="words">Words:</dt><dd class="words">12,345</dd><dt class="chapters">Chapters:</dt><dd class="chapters"><a href="/works/1/chapters/2">3</a>/10</dd></dl></dd>
  </dl>
  <div id="workskin"><div class="preface group">
    <h2 class="title heading">
      Sol de inverno
    </h2>
    <h3 class="byline heading">
      <a rel="author" href="/users/autora_x/pseuds/autora_x">autora_x</a>
    </h3>
    <div class="summary module" role="complementary">
      <h3 class="heading">Summary:</h3>
      <blockquote class="userstuff"><p>Primeira linha.</p><p>Segunda &amp; última.</p></blockquote>
    </div>
  </div></div></body></html>`;

  it('lê título, autoria, fandom, personagens, tags e resumo', () => {
    expect(parseAo3(html)).toEqual({
      title: 'Sol de inverno',
      authors: ['autora_x'],
      fandoms: ['Haikyuu!!'],
      characters: ['Hinata Shouyou', 'Kageyama Tobio', 'Sawamura Daichi & co'],
      relationships: ['Hinata Shouyou/Kageyama Tobio'],
      tags: ['Slow Burn', 'Fluff'],
      summary: 'Primeira linha.\n\nSegunda & última.',
      words: 12345,
      chapters: '3/10',
      rating: 'Teen And Up Audiences',
    });
  });

  it('página sem obra (login) não vira fanfic', () => {
    expect(parseAo3('<html><body><h2 class="heading">Log In</h2></body></html>')).toBeUndefined();
    expect(isAo3('https://archiveofourown.org/works/123')).toBe(true);
    expect(isAo3('https://www.wattpad.com/story/1')).toBe(false);
  });
});
