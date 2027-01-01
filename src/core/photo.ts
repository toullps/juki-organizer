import type { Ctx, Change } from './actions';
import { get, type Db, type Photo, type PhotoSlot } from './model';

const SAFE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** O banco recusa registros acima de 200 KB; aqui fica uma folga. */
export const PHOTO_MAX = 170_000;
export const photoId = (slot: PhotoSlot) => `photo:${slot}`;
export const photoOk = (data: unknown): data is string => typeof data === 'string' && data.length <= PHOTO_MAX && SAFE.test(data);
export const photoOf = (db: Db, slot: PhotoSlot): Photo | undefined => {
  const p = get(db, 'photo', photoId(slot));
  return p && photoOk(p.data) ? p : undefined;
};
export const setPhoto = (db: Db, c: Ctx, slot: PhotoSlot, patch: Partial<Pick<Photo, 'data' | 'y'>>): Change => {
  const old = get(db, 'photo', photoId(slot));
  if (!old && !patch.data) return [];
  return [{ ...(old ?? { ...c.base(photoId(slot)), kind: 'photo' as const, slot, y: 50, data: '' }), ...patch }];
};
