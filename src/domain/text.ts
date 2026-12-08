/** Para comparar textos sem diferenciar maiúsculas e acentos. */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
