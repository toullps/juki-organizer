import { balance } from './ledger';
import { settingsOf, type Backdrop, type Charm, type Db, type Emblem, type Palette, type Settings } from './model';
import { levelOf } from './progress';

export interface Look<T> { id: T; name: string; level: number }
/** O nível só abre opções de aparência. Conforto (claro, escuro, contraste, letra, fundo liso) é sempre livre. */
export const PALETTES: Look<Palette>[] = [{ id: 'rosa', name: 'Rosinha', level: 1 }, { id: 'perola', name: 'Pérola', level: 2 }, { id: 'baunilha', name: 'Baunilha', level: 3 }, { id: 'lavanda', name: 'Lavanda', level: 4 }, { id: 'ceu', name: 'Céu', level: 5 }, { id: 'jardim', name: 'Jardim', level: 7 }];
export const BACKDROPS: Look<Backdrop>[] = [{ id: 'fitas', name: 'Degradê', level: 1 }, { id: 'liso', name: 'Liso', level: 1 }, { id: 'poa', name: 'Bolinhas', level: 2 }, { id: 'xadrez', name: 'Xadrez', level: 4 }];
export const CHARMS: Look<Charm>[] = [{ id: 'tulipa', name: 'Tulipa', level: 1 }, { id: 'laco', name: 'Laço', level: 1 }, { id: 'coracao', name: 'Coração', level: 3 }, { id: 'flor', name: 'Flor', level: 5 }, { id: 'lua', name: 'Lua', level: 6 }];
export const EMBLEMS: Look<Emblem>[] = [{ id: 'morcego', name: 'Morcego', level: 1 }, { id: 'caveira', name: 'Caveira', level: 1 }, { id: 'rosa', name: 'Rosa', level: 1 }, { id: 'vela', name: 'Vela', level: 1 }];
/** A conta gótica é sempre preta e vermelha. A marca vem do servidor, então não muda por engano nem depende de nível. */
export const gothic = (s: Settings): Settings => ({ ...s, theme: 'dark', palette: 'gotico', charm: EMBLEMS.some((e) => e.id === s.charm) ? s.charm : 'morcego' });
/** Quem desliga XP e pontos fica com tudo aberto. */
export const isOpen = (db: Db, l: Look<unknown>): boolean => !settingsOf(db).game || levelOf(balance(db).xp).n >= l.level;
