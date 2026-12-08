// Busca nome, foto e preço de um link de produto pela Edge Function "link-preview" do Supabase.
// (O navegador não consegue ler páginas de outras lojas diretamente por causa do CORS.)
import { supabase } from './supabase';

export interface LinkPreview {
  title?: string;
  image?: string;
  price?: number;
  currency?: string;
  site?: string;
  url?: string;
  imageBlob?: Blob;
  description?: string;
  /** Só para fanfics do AO3 */
  fic?: { title?: string; authors: string[]; fandoms: string[]; characters: string[]; relationships: string[]; tags: string[]; summary?: string; words?: number; chapters?: string; rating?: string };
}

export class PreviewError extends Error {}

export async function fetchLinkPreview(url: string): Promise<LinkPreview> {
  if (!supabase) throw new PreviewError('Buscar dados do link precisa da conta conectada.');
  const { data, error } = await supabase.functions.invoke('link-preview', { body: { url } });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 404) throw new PreviewError('A busca automática ainda não foi ativada no Supabase (função "link-preview").');
    if (!navigator.onLine) throw new PreviewError('Sem internet agora. Preencha à mão ou tente depois.');
    throw new PreviewError('Não consegui buscar os dados desse link. Preencha à mão.');
  }
  if (data?.error) { console.warn('link-preview', data); throw new PreviewError(`Não deu para ler a página: ${data.error}. Tente de novo ou preencha à mão.`); }
  const out: LinkPreview = { title: data.title, image: data.image, price: data.price, currency: data.currency, site: data.site, url: data.url, description: data.description, fic: data.fic };
  if (data.imageData?.base64) {
    const bin = atob(data.imageData.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    out.imageBlob = new Blob([bytes], { type: data.imageData.type || 'image/jpeg' });
  }
  return out;
}

export function storeFromUrl(url: string): string | undefined {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return undefined; }
}
