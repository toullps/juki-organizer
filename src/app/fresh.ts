/** Quem deixa o app aberto por dias também recebe a versão nova: sem isto, um aparelho antigo segue fazendo as contas do jeito antigo. */
const NAME = /\/assets\/index-[\w-]+\.js/, TRIED = 'juki:versao';
export const versionIn = (html: string): string | undefined => NAME.exec(html)?.[0];
/** Nada aberto nem escrito pela metade. O Foco guarda a sessão na própria tela. */
export function idle(doc: Document = document, path = location.pathname): boolean {
  if (path === '/foco' || doc.querySelector('dialog[open]')) return false;
  const at = doc.activeElement;
  if (at && /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName)) return false;
  return ![...doc.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input:not([type]), input[type=text], input[type=search], input[type=url], input[type=email], input[type=password]')].some((f) => !!f.value.trim());
}
export function keepFresh() {
  const mine = versionIn([...document.scripts].map((s) => s.src).join('\n'));
  if (!mine) return;
  let asked = 0, next: string | undefined;
  const look = async () => {
    if (!next && navigator.onLine && Date.now() - asked > 60_000) {
      asked = Date.now();
      try { const r = await fetch('/', { cache: 'no-cache' }), v = r.ok ? versionIn(await r.text()) : undefined; if (v && v !== mine) next = v; } catch { /* sem internet: olha de novo depois */ }
    }
    // Uma tentativa por versão: se a página voltar igual, não fica recarregando.
    if (!next || !idle() || sessionStorage.getItem(TRIED) === next) return;
    sessionStorage.setItem(TRIED, next);
    location.reload();
  };
  document.addEventListener('visibilitychange', () => void look());
  window.addEventListener('focus', () => void look());
  window.setInterval(() => void look(), 5 * 60_000);
}
