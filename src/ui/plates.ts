import type { DoodleId, PlateId, SceneId } from '../core/plate';

/** Desenhos da alimentação em texto SVG, para servirem na tela e também na imagem que vai para o us. Tudo em folhas de 100 por 100; as comidinhas, em 32 por 32. */
interface Pal { rosa: string; azul: string; lilas: string; creme: string; mark: string; w: string; rim: string; ink: string; glow: string }
export const ROSE: Pal = { rosa: '#fbe9ee', azul: '#e6f0f8', lilas: '#eeebf8', creme: '#fbf4e6', mark: '#ffffff', w: '#ffffff', rim: '#ead9de', ink: '#6b4450', glow: '#ffffff' };
export const GOTH: Pal = { rosa: '#451a20', azul: '#2c2f34', lilas: '#33283a', creme: '#211c1d', mark: '#ffffff', w: '#151112', rim: '#8e2f3b', ink: '#eee2dd', glow: '#eee2dd' };
export const palOf = (goth: boolean) => (goth ? GOTH : ROSE);

const around = (n: number, r: number, f: (x: number, y: number) => string) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI - Math.PI / 2; return f(Math.round((50 + r * Math.cos(t)) * 10) / 10, Math.round((50 + r * Math.sin(t)) * 10) / 10); }).join('');
const HEART = 'M50 89C22 70 9 54 9 36 9 22 19 13 31 13c9 0 15 5 19 12 4-7 10-12 19-12 12 0 22 9 22 23 0 18-13 34-41 53Z';

export function sceneSvg(id: SceneId, p: Pal): string {
  const base = (c: string) => `<rect width="100" height="100" fill="${c}"/>`, soft = p === GOTH ? 0.045 : 0.6;
  if (id === 'xadrez') return base(p.rosa) + [0, 1, 2, 3, 4].map((i) => `<path d="M${i * 20} 0h10v100h-10ZM0 ${i * 20}h100v10H0Z" fill="${p.mark}" opacity="${soft * 0.8}"/>`).join('');
  if (id === 'bolinhas') return base(p.azul) + Array.from({ length: 42 }, (_, i) => `<circle cx="${(i % 6) * 20 + (Math.floor(i / 6) % 2 ? 10 : 0)}" cy="${Math.floor(i / 6) * 17}" r="2" fill="${p.mark}" opacity="${soft * 1.4}"/>`).join('');
  return base(p[id]);
}
/** Uma forma lisa com uma borda fina. */
export function plateSvg(id: PlateId, p: Pal): string {
  const line = `fill="${p.w}" stroke="${p.rim}" stroke-width="1.200" stroke-linejoin="round"`;
  if (id === 'coracao') return `<path d="${HEART}" ${line}/>`;
  if (id === 'flor') return `<g ${line}>${around(8, 28, (x, y) => `<circle cx="${x}" cy="${y}" r="14.500"/>`)}</g><circle cx="50" cy="50" r="34" fill="${p.w}"/>`;
  if (id === 'nuvem') return `<path d="M25 84C10 84 4 73 8 63c-7-8-3-22 9-24 1-14 15-22 27-16 10-10 29-7 33 8 14 1 20 15 14 25 6 12-1 27-17 27-7 7-18 8-25 3-8 4-18 3-24-2Z" ${line}/>`;
  if (id === 'gatinho') return `<path d="M17 36 16 11c0-2 2-3 4-2l18 9.500a40 40 0 0 1 24 0L80 9c2-1 4 0 4 2l-1 25a38.500 38.500 0 1 1-66 0Z" ${line}/>`;
  if (id === 'morcego') return `<path d="M20 33 24 8c0-1 1-1 2 0l14 10.500a40 40 0 0 1 20 0L74 8c1-1 2-1 2 0l4 25a38.500 38.500 0 1 1-60 0Z" ${line}/>`;
  if (id === 'caixao') return `<path d="M35 5h30l20 26-14 64H29L15 31Z" ${line}/>`;
  if (id === 'quadrado') return `<rect x="12" y="12" width="76" height="76" rx="17" ${line}/>`;
  return `<circle cx="50" cy="50" r="40" ${line}/><circle cx="50" cy="50" r="31" fill="none" stroke="${p.rim}" stroke-width=".8" opacity=".7"/>`;
}

/** Comidinhas: contorno na cor do texto e poucas cores chapadas. */
const BOWL = '<path d="M4 16h24c0 6-4 11-9 11h-6c-5 0-9-5-9-11Z" fill="#f9d5df"/><path d="M8 20c1 2 2 3 4 4" stroke="#fff"/>';
const STEAM = '<path d="M12 9c-2-2 2-3 0-5M17 9c-2-2 2-3 0-5"/>';
/** Os detalhes de dentro são sempre escuros, mesmo quando o contorno é claro. */
const DARK = ' stroke="#5b3a44"';
const FACE = (y: number, x = 16) => `<path d="M${x - 3.5} ${y}v.5M${x + 3.5} ${y}v.5M${x - 1.2} ${y + 1.500}q1.200 1.200 2.400 0"${DARK}/>`;
const ART: Record<DoodleId, string> = {
  cafe: `${STEAM}<path d="M6 13h17v7c0 4-3 7-7 7h-3c-4 0-7-3-7-7Z" fill="#fff6ef"/><path d="M23 15h2a3.500 3.500 0 0 1 0 7h-2.500"/><path d="M7 15h15" stroke="#b98a6a" stroke-width="2.500"/>${FACE(19.5, 14.5)}`,
  leite: `<path d="M9 11h14v15c0 1-1 2-2 2H11c-1 0-2-1-2-2Z" fill="#eaf3fb"/><path d="m9 11 3-5h8l3 5M12 6V4h8v2" fill="#bcd9ef"/>${FACE(18)}`,
  suco: `<path d="M8 11h16l-2 15c0 1-1 2-2 2h-8c-1 0-2-1-2-2Z" fill="#fff"/><path d="M9 15h14l-1.500 11-1.500 1h-8l-1.500-1Z" fill="#fbc98a" stroke="none"/><path d="M8 11h16l-2 15c0 1-1 2-2 2h-8c-1 0-2-1-2-2ZM16 11l3-8h4"/>${FACE(19)}`,
  pao: `<path d="M8 27V16c-5-2-4-10 2-10h12c6 0 7 8 2 10v11Z" fill="#f8deb4"/><path d="M8 27V16c-5-2-4-10 2-10" stroke="#c98d55" opacity=".5"/>${FACE(17)}`,
  ovo: `<path d="M16 5c5 0 6 4 9 7 4 4 2 10-3 11-3 0-4 4-9 4-6 0-6-5-8-8-3-6 3-14 11-14Z" fill="#fff"/><circle cx="16" cy="16" r="5" fill="#fbd166"/><path d="M13.500 15v.5M18.500 15v.5M15 17.500q1 1 2 0"${DARK}/>`,
  arroz: `<path d="M6 16c0-5 4-9 10-9s10 4 10 9Z" fill="#fff"/><path d="M12 12h1M17 10h1M20 13h1M15 14h1"${DARK}/>${BOWL}`,
  feijao: `<path d="M6 16c1-4 5-6 10-6s9 2 10 6Z" fill="#9a5c4c"/><ellipse cx="12" cy="13.500" rx="2" ry="1.300" fill="#c58470"/><ellipse cx="19" cy="13" rx="2" ry="1.300" fill="#c58470"/>${BOWL}`,
  salada: `<path d="M5 16c-1-4 3-6 5-5 0-4 6-5 8-2 3-2 7 1 6 3 3 0 3 3 2 4Z" fill="#b9dca9"/><circle cx="19" cy="13" r="2.500" fill="#f0837d"/><path d="M11 12l2 3"/>${BOWL}`,
  frango: '<path d="M14 5c7-3 14 4 11 11-2 5-8 7-12 5l-4 4c0 3-4 3-4 0-3 0-3-4 0-4l4-4c-2-4 0-10 5-12Z" fill="#efb27d"/><path d="M15 9c2-1 5 0 6 2" stroke="#fff"/>',
  peixe: '<path d="M4 16c4-7 13-9 19-2l5-4v12l-5-4c-6 7-15 5-19-2Z" fill="#f7b9a5"/><path d="M9 15v.5M14 11c2 3 2 7 0 10M18 12c2 2 2 6 0 8"/>',
  hamburguer: '<path d="M5 14c0-6 5-9 11-9s11 3 11 9Z" fill="#f3c07f"/><path d="M12 9h1M17 8h1M21 11h1" stroke="#fff"/><path d="M4 16c3-2 4 2 7 0s4 2 7 0 4 2 9 0" fill="none" stroke="#8fc07c" stroke-width="2.500"/><path d="M5 19h22v2H5Z" fill="#8c5243"/><path d="M5 23h22c0 3-2 4-4 4H9c-2 0-4-1-4-4Z" fill="#f3c07f"/>',
  pizza: '<path d="M4 9c8-5 16-5 24 0L16 29Z" fill="#fbdc8f"/><path d="M4 9c8-5 16-5 24 0l-1.500 3c-7-4-14-4-21 0Z" fill="#e6a768"/><circle cx="13" cy="15" r="2" fill="#e9736c"/><circle cx="19" cy="17" r="2" fill="#e9736c"/><circle cx="16" cy="23" r="1.500" fill="#e9736c"/>',
  massa: `<path d="M6 16c0-5 4-8 10-8s10 3 10 8Z" fill="#fbdc8f"/><path d="M9 15c0-3 4-3 4 0M13 12c2-3 6-1 5 3M19 15c0-3 4-3 4 0"/><circle cx="16" cy="9" r="2.500" fill="#d9736a"/>${BOWL}`,
  sushi: '<ellipse cx="16" cy="12" rx="10" ry="6" fill="#fff"/><path d="M6 12v9c0 3 4 6 10 6s10-3 10-6v-9c0 3-4 6-10 6S6 15 6 12Z" fill="#4f5b52"/><circle cx="14.500" cy="12" r="2.500" fill="#f79a84"/><circle cx="19" cy="12" r="1.800" fill="#a6cf8f"/>',
  batata: '<path d="M9 14 8 6h3l1 8 0-10h3v10l1-9h3l-1 9 3-7 3 1-3 7" fill="#fbd777"/><path d="M6 13c6 3 14 3 20 0l-3 15H9Z" fill="#ef8f93"/><path d="M13 20q3 3 6 0" stroke="#fff"/>',
  carne: '<path d="M7 10c5-6 16-6 19 1 3 8-4 9-8 11s-9 6-12 1 0-9 1-13Z" fill="#d9736a"/><path d="M11 12c3-4 9-4 11 0 1 4-3 5-6 6s-6 3-7 1 1-5 2-7Z" fill="#f0a09a" stroke="none"/><circle cx="17" cy="12.500" r="2" fill="#fff"/>',
  sopa: `${STEAM}<path d="M5 16c2-3 20-3 22 0Z" fill="#f6b06f"/>${BOWL}`,
  iogurte: `<path d="M7 11h18l-2 15c0 1-1 2-2 2H11c-1 0-2-1-2-2Z" fill="#fff"/><path d="M6 8h20v3H6Z" fill="#f5b5c6"/><path d="M8 17h16l-.5 4h-15Z" fill="#f9d5df" stroke="none"/><path d="M19 8l4-5"/>${FACE(18)}`,
  queijo: '<path d="M4 17 20 6c5 1 8 5 8 11v9H4Z" fill="#fbd777"/><path d="M4 17h24"/><circle cx="11" cy="22" r="2" fill="#f0bb4a"/><circle cx="20" cy="21" r="1.700" fill="#f0bb4a"/><circle cx="19" cy="12" r="1.500" fill="#f0bb4a"/>',
  chocolate: '<path d="M8 4h16v14H8Z" fill="#a0694f"/><path d="M16 4v14M8 11h16"/><path d="M6 16l3-2 3 2 4-2 4 2 3-2 3 2v11c0 1-1 1-1 1H7s-1 0-1-1Z" fill="#f5b5c6"/>',
  bolo: '<path d="M4 15 21 7c4 1 7 4 7 8v11H4Z" fill="#fde7c8"/><path d="M4 15h24v3c-2 2-4 0-5 1s-3 2-5 0-4 1-6 0-5 2-8 0Z" fill="#f5b5c6"/><path d="M4 23h24" stroke="#f5b5c6"/><circle cx="20" cy="7" r="3" fill="#e9616a"/>',
  sorvete: '<path d="m9 16 7 14 7-14Z" fill="#eec08a"/><path d="m12 17 6 8M20 17l-6 8"/><path d="M7 16c-2-3 1-5 2-5-1-5 3-7 7-7s8 2 7 7c1 0 4 2 2 5-2 2-3 0-5 1s-2 1-4 0-2 1-4 0-3 1-5-1Z" fill="#f9c6d3"/>',
  biscoito: `<circle cx="16" cy="16" r="11" fill="#eabf8b"/><circle cx="12" cy="11" r="1.500" fill="#8c5243"/><circle cx="20" cy="12" r="1.500" fill="#8c5243"/><circle cx="11" cy="20" r="1.500" fill="#8c5243"/><circle cx="21" cy="21" r="1.500" fill="#8c5243"/><path d="M14 16v.5M18 16v.5M15 18.500q1 1 2 0"${DARK}/>`,
  morango: '<path d="M16 29C8 25 4 18 6 12c2-4 18-4 20 0 2 6-2 13-10 17Z" fill="#ee7d86"/><path d="M8 10c3 2 6 1 8-2 2 3 5 4 8 2-1-3-4-3-6-3l1-3h-3l-1 3c-3 0-6 0-7 3Z" fill="#a6cf8f"/><path d="M11 15v1M21 15v1M16 24v1M12 20v1M20 20v1" stroke="#fff"/>',
  banana: '<path d="M9 4c0 9 5 16 17 17 2 0 2 3 0 4C14 29 4 20 6 5Z" fill="#fbdc6e"/><path d="M6 5 7 3h2v1M10 13c2 5 6 8 11 9"/>',
  maca: `<path d="M16 10c3-3 11-2 11 6 0 7-5 12-8 12-1 0-2-1-3-1s-2 1-3 1c-3 0-8-5-8-12 0-8 8-9 11-6Z" fill="#ee8a86"/><path d="M16 10c0-3 1-5 3-6"/><path d="M18 7c2-3 5-3 7-2-1 3-4 4-7 2Z" fill="#a6cf8f"/>${FACE(17)}`,
  uva: '<path d="M16 9V4h4"/><g fill="#b79bdc"><circle cx="10" cy="12" r="3.500"/><circle cx="16" cy="12" r="3.500"/><circle cx="22" cy="12" r="3.500"/><circle cx="13" cy="17.500" r="3.500"/><circle cx="19" cy="17.500" r="3.500"/><circle cx="16" cy="23" r="3.500"/></g>',
  laranja: `<circle cx="16" cy="18" r="10.500" fill="#f9b566"/><path d="M16 8c1-4 5-5 8-3-1 3-5 5-8 3Z" fill="#a6cf8f"/>${FACE(18)}`,
  cenoura: '<path d="M5 28C7 18 12 10 18 10c5 0 6 5 3 9-3 3-9 7-16 9Z" fill="#f6a268"/><path d="M20 11c0-4 1-6 3-7M21 12c3-3 5-3 7-2M20 11c4 0 6 2 7 4" stroke="#7fb06d" stroke-width="2.200"/><path d="m13 15 2 2M10 20l2 2"/>',
  prato: '<circle cx="16" cy="16" r="9" fill="#fff"/><circle cx="16" cy="16" r="5.500" fill="#f9d5df"/><path d="M3 6v6M3 12v14M29 6c-2 2-2 8 0 9v11"/>',
};
export const doodleSvg = (id: DoodleId, goth = false) => `<g fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round">${goth ? ART[id].replaceAll('#f9d5df', '#8e2f3b') : ART[id]}</g>`;
/** As comidinhas arrumadas no meio do prato. */
const SPOTS: [number, number, number][][] = [[], [[50, 52, 1.35]], [[38, 54, 1], [63, 50, 1]], [[50, 38, 0.9], [37, 61, 0.9], [64, 61, 0.9]], [[38, 41, 0.78], [63, 41, 0.78], [38, 65, 0.78], [63, 65, 0.78]], [[50, 34, 0.68], [33, 49, 0.68], [67, 49, 0.68], [40, 68, 0.68], [61, 68, 0.68]]];
export const servedSvg = (ids: DoodleId[], p: Pal) => `<g style="color:${p.ink}" color="${p.ink}">${ids.slice(0, 5).map((id, i, l) => { const [x, y, k] = SPOTS[l.length][i]; return `<g transform="translate(${x - 16 * k} ${y - 16 * k}) scale(${k})">${doodleSvg(id, p === GOTH)}</g>`; }).join('')}</g>`;
/** Uma prévia do desenho inteiro em uma página só, para escolher e conferir. */
export const wrap = (body: string, size = 100) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="640" height="640">${body}</svg>`;
