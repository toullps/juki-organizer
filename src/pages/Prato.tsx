import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { MealTime } from '../core/model';
import { CIRCLE, frame, GOTH_PLATES, GOTH_SCENES, outline, PLATES, plateOf, SCENES, tidy, type PlateId, type SceneId } from '../core/plate';
import { Button, Pick, Sheet } from '../ui/kit';
import { Dish, useGoth } from '../ui/plate';
import { palOf, plateSvg, sceneSvg } from '../ui/plates';

export interface Plated { image: string; cut: string; plate: PlateId; scene: SceneId }
const N = 320;
/** Fotos do diário são bem pequenas: no máximo perto de 20 KB cada. */
const LIGHT = 27_000;

/** Corta o quadrado da comida e pinta o resto de uma cor só, que quase não ocupa espaço. */
function cutPhoto(img: HTMLImageElement, mask?: Float32Array): { image: string; cut: string } | undefined {
  const w = img.naturalWidth, h = img.naturalHeight;
  let f = { x: (w - Math.min(w, h)) / 2, y: (h - Math.min(w, h)) / 2, side: Math.min(w, h), cut: CIRCLE };
  if (mask) { const loops = outline(mask, N); if (!loops.length) return undefined; f = frame(loops, w, h); }
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!;
  for (let side = Math.min(400, Math.ceil(f.side)); ; side = Math.round(side * 0.85)) {
    canvas.width = canvas.height = side;
    // Uma folga em volta: o contorno do app corta depois, sem deixar borda da cor de fundo.
    const path = new Path2D(f.cut);
    const shape = document.createElement('canvas');
    shape.width = shape.height = side;
    const s = shape.getContext('2d')!;
    s.scale(side / 100, side / 100); s.lineWidth = 6; s.stroke(path); s.fill(path);
    s.globalCompositeOperation = 'source-in';
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.drawImage(img, (-f.x * side) / f.side, (-f.y * side) / f.side, (w * side) / f.side, (h * side) / f.side);
    ctx.fillStyle = '#cdb9a8';
    ctx.fillRect(0, 0, side, side);
    ctx.drawImage(shape, 0, 0);
    for (const q of [0.76, 0.66, 0.56]) { const image = canvas.toDataURL('image/jpeg', q); if (image.length <= LIGHT || (side < 220 && q < 0.6)) return { image, cut: f.cut }; }
  }
}

/** Recorta a comida e deixa escolher o pratinho e o fundo. */
export function MontarPrato({ photo, at, was, onDone, onClose }: { photo: string; at: MealTime; was?: { plate?: string; scene?: string }; onDone: (p: Plated) => void; onClose: () => void }) {
  const goth = useGoth(), first = plateOf(at, goth, was);
  const [plate, setPlate] = useState(first.plate);
  const [scene, setScene] = useState(first.scene);
  const [img, setImg] = useState<HTMLImageElement>();
  const [mask, setMask] = useState<Float32Array>();
  const [cut, setCut] = useState<{ image: string; cut: string }>();
  const [state, setState] = useState<'wait' | 'ok' | 'whole' | 'fail'>('wait');
  const [brush, setBrush] = useState(false);
  useEffect(() => {
    let on = true;
    void (async () => {
      const i = new Image();
      i.src = photo;
      await i.decode();
      if (!on) return;
      setImg(i); setCut(cutPhoto(i));
      try {
        const { findFoodIn } = await import('../ui/cutout');
        const m = await findFoodIn(i), part = tidy(m, N), got = part > 0.015 ? cutPhoto(i, m) : undefined;
        if (!on) return;
        if (got) { setMask(m); setCut(got); setState('ok'); } else setState('fail');
      } catch { if (on) setState('fail'); }
    })().catch(() => on && setState('fail'));
    return () => { on = false; };
  }, [photo]);
  const whole = () => { if (img) { setCut(cutPhoto(img)); setState('whole'); } };
  const again = () => { const got = img && mask && cutPhoto(img, mask); if (got) { setCut(got); setState('ok'); } };
  const start = () => { if (!mask) setMask(new Float32Array(N * N)); setBrush(true); };
  const say = state === 'wait' ? 'Recortando a comida. Na primeira vez demora um pouquinho.' : state === 'fail' ? 'Não achei a comida sozinho. Dá para pintar com o dedo ou usar a foto redondinha.' : '';
  return <Sheet title={brush ? 'Arrumar o recorte' : 'Montar o pratinho'} onClose={onClose}>{brush && img && mask
    ? <Brush img={img} mask={mask} onDone={(m) => { setBrush(false); tidy(m, N); const got = cutPhoto(img, m); if (got) { setMask(m); setCut(got); setState('ok'); } }} />
    : <div className="stack">
      <div className={`plating ${state === 'wait' ? 'busy' : ''}`}><Dish at={at} of={{ ...cut, plate, scene }} /></div>
      <p className="fine center" role="status">{say}</p>
      {state !== 'wait' && <div className="actions center-row"><Button onClick={start}>arrumar o recorte</Button>{state === 'ok' ? <Button kind="text" onClick={whole}>usar a foto redondinha</Button> : state === 'whole' && mask && <Button kind="text" onClick={again}>voltar ao recorte</Button>}</div>}
      <Choose goth={goth} plate={plate} scene={scene} setPlate={setPlate} setScene={setScene} />
      <Button kind="main" disabled={!cut || state === 'wait'} onClick={() => cut && onDone({ ...cut, plate, scene })}>Pronto</Button>
    </div>}</Sheet>;
}
/** Prato e fundo, em miniaturas. */
export function Choose({ goth, plate, scene, setPlate, setScene }: { goth: boolean; plate: PlateId; scene: SceneId; setPlate: (p: PlateId) => void; setScene: (s: SceneId) => void }) {
  const p = palOf(goth), mini = (svg: string, box = '0 0 100 100') => <svg viewBox={box} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
  return <div className="stack tight">
    <div className="minis" role="group" aria-label="Prato">{(goth ? GOTH_PLATES : PLATES).map(([id, name]) => <button type="button" key={id} aria-pressed={plate === id} aria-label={`Prato ${name}`} title={name} onClick={() => setPlate(id)}>{mini(plateSvg(id, p))}</button>)}</div>
    <div className="minis" role="group" aria-label="Fundo">{(goth ? GOTH_SCENES : SCENES).map(([id, name]) => <button type="button" key={id} aria-pressed={scene === id} aria-label={`Fundo ${name}`} title={name} onClick={() => setScene(id)}>{mini(sceneSvg(id, p), '0 0 46 46')}</button>)}</div>
  </div>;
}
/** Pinta com o dedo o que é comida e apaga o que não é. */
function Brush({ img, mask, onDone }: { img: HTMLImageElement; mask: Float32Array; onDone: (m: Float32Array) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), work = useRef(mask.slice()), last = useRef<[number, number]>(undefined);
  const [mode, setMode] = useState<'on' | 'off'>('off');
  const [size, setSize] = useState(14);
  const w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, 640 / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k);
  const paint = () => {
    const ctx = canvas.current!.getContext('2d')!, veil = document.createElement('canvas');
    veil.width = veil.height = N;
    const v = veil.getContext('2d')!, d = v.createImageData(N, N);
    for (let i = 0; i < N * N; i++) if (work.current[i] < 0.5) { d.data[i * 4] = 244; d.data[i * 4 + 1] = 226; d.data[i * 4 + 2] = 232; d.data[i * 4 + 3] = 205; }
    v.putImageData(d, 0, 0);
    ctx.drawImage(img, 0, 0, W, H);
    ctx.drawImage(veil, 0, 0, W, H);
  };
  useEffect(paint, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dab = (x: number, y: number) => {
    const rx = (size / 400) * N * Math.max(1, H / W), ry = (size / 400) * N * Math.max(1, W / H);
    for (let j = Math.max(0, Math.floor(y - ry)); j <= Math.min(N - 1, y + ry); j++) for (let i = Math.max(0, Math.floor(x - rx)); i <= Math.min(N - 1, x + rx); i++) if (((i - x) / rx) ** 2 + ((j - y) / ry) ** 2 <= 1) work.current[j * N + i] = mode === 'on' ? 1 : 0;
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * N, y = ((e.clientY - r.top) / r.height) * N, [a, b] = last.current, steps = Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / 3));
    for (let i = 1; i <= steps; i++) dab(a + ((x - a) * i) / steps, b + ((y - b) * i) / steps);
    last.current = [x, y];
    paint();
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => { e.currentTarget.setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); last.current = [((e.clientX - r.left) / r.width) * N, ((e.clientY - r.top) / r.height) * N]; move(e); };
  return <div className="stack">
    <Pick label="O que o dedo faz" value={mode} options={[['off', 'apagar'], ['on', 'trazer de volta']]} onPick={(m) => m && setMode(m)} />
    <canvas ref={canvas} className="brush" width={W} height={H} onPointerDown={down} onPointerMove={move} onPointerUp={() => { last.current = undefined; }} onPointerCancel={() => { last.current = undefined; }} />
    <Pick label="Tamanho do pincel" value={size} options={[[7, 'fino'], [14, 'médio'], [28, 'grosso']]} onPick={(s) => s && setSize(s)} />
    <Button kind="main" onClick={() => onDone(work.current)}>Pronto</Button>
  </div>;
}
