import { describe, expect, it } from 'vitest';
import { parsePreview, priceToCents } from '../../supabase/functions/link-preview/index';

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
