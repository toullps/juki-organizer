import type { Habit } from '../core/model';
import type { IconName } from './kit';

/** Desenhos que dá para escolher em um hábito. */
export const HABIT_ICONS: [IconName, string][] = [['cuidado', 'mão com coração'], ['dente', 'dente'], ['pontos', 'brilho'], ['laco', 'flor de lótus'], ['remedio', 'remédio'], ['treino', 'treino'], ['sono', 'cama'], ['lua', 'lua'], ['sol', 'sol'], ['livro', 'livro'], ['estudos', 'estudos'], ['nota', 'caderno'], ['casa', 'casa'], ['xicara', 'xícara'], ['comida', 'comida'], ['agua', 'gota'], ['musica', 'música'], ['criar', 'pincel'], ['jogo', 'jogo'], ['desejo', 'coração'], ['favorito', 'estrela'], ['tulipa', 'tulipa'], ['moeda', 'carteira'], ['conversa', 'conversa']];
/** Sem escolha, um palpite pelo nome, só para reconhecer de longe. */
const LOOKS: [RegExp, IconName][] = [[/água|agua|hidrat/i, 'agua'], [/dente|fio dental|boca/i, 'dente'], [/skin|rosto|pele|protetor/i, 'pontos'], [/remédio|remedio|vitamina|comprimido/i, 'remedio'], [/treino|academia|exerc|caminh|along/i, 'treino'], [/dormir|sono|cama|deitar/i, 'sono'], [/ler|leitura|livro|capítulo/i, 'livro'], [/estud/i, 'estudos'], [/casa|louça|arrumar/i, 'casa'], [/cabelo|unha|banho/i, 'laco'], [/escrever|diário/i, 'nota'], [/café|chá|comer|almoç/i, 'xicara']];
export const lookOf = (h: Habit): IconName => HABIT_ICONS.find(([id]) => id === h.icon)?.[0] ?? LOOKS.find(([re]) => re.test(h.name))?.[1] ?? 'cuidado';
