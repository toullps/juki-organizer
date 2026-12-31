import { balance } from './ledger';
import { settingsOf, type Backdrop, type Charm, type Db, type Palette } from './model';
import { levelOf } from './progress';

export interface Look<T> { id: T; name: string; level: number }
/** O nível só abre opções de aparência. Conforto (claro, escuro, contraste, letra, fundo liso) é sempre livre. */
export const PALETTES: Look<Palette>[] = [{ id: 'rosa', name: 'Rosinha', level: 1 }, { id: 'perola', name: 'Pérola', level: 2 }, { id: 'baunilha', name: 'Baunilha', level: 3 }, { id: 'lavanda', name: 'Lavanda', level: 4 }, { id: 'ceu', name: 'Céu', level: 5 }, { id: 'jardim', name: 'Jardim', level: 7 }];
export const BACKDROPS: Look<Backdrop>[] = [{ id: 'fitas', name: 'Degradê', level: 1 }, { id: 'liso', name: 'Liso', level: 1 }, { id: 'poa', name: 'Bolinhas', level: 2 }, { id: 'xadrez', name: 'Xadrez', level: 4 }];
export const CHARMS: Look<Charm>[] = [{ id: 'tulipa', name: 'Tulipa', level: 1 }, { id: 'laco', name: 'Laço', level: 1 }, { id: 'coracao', name: 'Coração', level: 3 }, { id: 'flor', name: 'Flor', level: 5 }, { id: 'lua', name: 'Lua', level: 6 }];
/** Quem desliga XP e pontos fica com tudo aberto. */
export const isOpen = (db: Db, l: Look<unknown>): boolean => !settingsOf(db).game || levelOf(balance(db).xp).n >= l.level;
