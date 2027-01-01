import type { IconName } from './kit';

/** Desenho de cada área; nas que a pessoa criou, um palpite pelo nome. */
const LOOKS: [RegExp, IconName][] = [[/casa|lar\b/i, 'casa'], [/trabalho|emprego|freela/i, 'trabalho'], [/finan|dinheiro|conta/i, 'moeda'], [/pessoal|^eu$/i, 'tulipa'], [/bem-estar|cuidado|beleza/i, 'laco'], [/saúde|saude|médic/i, 'remedio'], [/lazer|série|filme/i, 'tela'], [/relacion|amig|famíl|famil/i, 'desejo'], [/projeto|criativ|arte/i, 'criar'], [/estud|curso|escola|faculdade/i, 'estudos'], [/música|musica|k-?pop/i, 'musica'], [/jogo|game/i, 'jogo'], [/livro|leitura|fic/i, 'livro'], [/treino|academia|esporte/i, 'treino'], [/comida|cozinha|mercado/i, 'comida']];
export const areaLook = (name: string): IconName => LOOKS.find(([re]) => re.test(name))?.[1] ?? 'pontos';
