import type { IconName } from './kit';

/** Cor e desenho de cada tipo de gasto. A cor é do nome, então não muda quando a ordem muda. */
const LOOKS: [RegExp, IconName, number][] = [[/mercado|feira/i, 'carrinho', 2], [/casa|aluguel|luz|água/i, 'casa', 6], [/transporte|carro|uber|ônibus/i, 'carro', 1], [/comida|restaurante|lanche/i, 'comida', 3], [/saúde|saude|farmácia|médic/i, 'remedio', 7], [/lazer|cinema|show/i, 'tela', 4], [/compras|roupa|presente/i, 'sacola', 0], [/assinatura/i, 'repete', 9], [/dívida|divida/i, 'nota', 8], [/^outros$/i, 'pontos', 5], [/estud|curso/i, 'estudos', 9], [/música|musica|k-?pop/i, 'musica', 8], [/jogo|game/i, 'jogo', 4], [/livro/i, 'livro', 1], [/pet|gato|cachorro|beleza/i, 'desejo', 0]];
export function moneyLook(name: string): { icon: IconName; tone: number } {
  const hit = LOOKS.find(([re]) => re.test(name));
  return hit ? { icon: hit[1], tone: hit[2] } : { icon: 'moeda', tone: [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 10 };
}
