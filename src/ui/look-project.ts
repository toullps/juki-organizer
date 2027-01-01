import type { BlockType } from '../core/model';
import type { DocKind } from '../core/projects';
import type { IconName } from './kit';

/** Desenhos que dá para escolher em um projeto. */
export const PROJECT_ICONS: [IconName, string][] = [['estudos', 'estudos'], ['livro', 'livro'], ['criar', 'pincel'], ['foto', 'foto'], ['casa', 'casa'], ['musica', 'música'], ['tela', 'vídeo'], ['jogo', 'jogo'], ['nota', 'caderno'], ['trabalho', 'pasta de trabalho'], ['moeda', 'carteira'], ['agenda', 'calendário'], ['presente', 'presente'], ['comida', 'comida'], ['treino', 'treino'], ['tulipa', 'tulipa'], ['laco', 'flor de lótus'], ['desejo', 'coração'], ['favorito', 'estrela'], ['pontos', 'brilho'], ['lua', 'lua'], ['us', 'duas pessoas'], ['projetos', 'pasta']];
const LOOKS: [RegExp, IconName][] = [[/aprend|estud|curso|corean|ingl[eê]s|japon|idioma|l[ií]ngua/i, 'estudos'], [/foto|[aá]lbum|scrap/i, 'foto'], [/quarto|casa|decor|reform|arrum|mudan/i, 'casa'], [/m[uú]sica|violão|piano|cantar|k-?pop|dan[cç]/i, 'musica'], [/livro|fic|escrev|ler\b|leitura/i, 'livro'], [/viag|festa|show|anivers/i, 'agenda'], [/desenh|pint|arte|croch|tric|costur|cer[aâ]mica/i, 'criar'], [/jogo|game/i, 'jogo'], [/v[ií]deo|canal|s[eé]rie|filme/i, 'tela'], [/cozinh|receita|comida/i, 'comida'], [/treino|correr|academia/i, 'treino'], [/dinheiro|juntar|guardar/i, 'moeda']];
export const projectLook = (p: { name: string; icon?: string }): IconName => PROJECT_ICONS.find(([id]) => id === p.icon)?.[0] ?? LOOKS.find(([re]) => re.test(p.name))?.[1] ?? 'projetos';
export const PIECE_ICON: Record<BlockType, IconName> = { words: 'conversa', docs: 'livro', links: 'link', song: 'musica', can: 'favorito', why: 'frase', photos: 'foto', buy: 'loja', sizes: 'arrumar', list: 'lista', notes: 'nota' };
export const DOC_ICON: Record<DocKind, IconName> = { book: 'livro', video: 'tela', doc: 'nota', page: 'link' };
