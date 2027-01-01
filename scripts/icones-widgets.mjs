/** Põe os ícones do app dentro de public/widgets/juki.js. Uso: node scripts/icones-widgets.mjs (precisa do playwright). */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as P from '@phosphor-icons/react/dist/ssr';
const { chromium } = createRequire(import.meta.url)('playwright');
const NAMES = { sol: 'Sun', agenda: 'CalendarBlank', cuidado: 'HandHeart', certo: 'Check', outra: 'ArrowsClockwise', musica: 'MusicNotes', dinheiro: 'Wallet', desejo: 'Heart', livro: 'BookOpen', nota: 'NotePencil', aspas: 'Quotes', foto: 'Image', us: 'Users', xicara: 'Coffee', agua: 'Drop', dente: 'Tooth', brilho: 'Sparkle', remedio: 'Pill', treino: 'Barbell', sono: 'Moon', casa: 'House', banho: 'Shower', lotus: 'FlowerLotus', cama: 'Bed', estudos: 'GraduationCap', comida: 'ForkKnife', criar: 'PaintBrush', jogo: 'GameController', favorito: 'Star', tulipa: 'FlowerTulip', conversa: 'ChatCircle' };
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 84, height: 84 } }), out = {};
for (const [name, from] of Object.entries(NAMES)) {
  const svg = renderToStaticMarkup(createElement(P[`${from}Icon`] ?? P[from], { size: 84, color: '#6b6667', weight: name === 'certo' ? 'bold' : name === 'aspas' ? 'fill' : 'regular' }));
  await page.setContent(`<body style="margin:0">${svg}</body>`);
  out[name] = (await page.screenshot({ omitBackground: true })).toString('base64');
}
await browser.close();
const file = new URL('../public/widgets/juki.js', import.meta.url);
writeFileSync(file, readFileSync(file, 'utf8').replace(/^const ICONS = .*$/m, `const ICONS = ${JSON.stringify(out).replace(/"(\w+)":"/g, '$1:"').replace(/"/g, "'")};`));
