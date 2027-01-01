import * as ort from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import model from '../assets/recorte.onnx?url';

/** Separa a comida do fundo no próprio aparelho, com o modelo U²-Netp (Apache 2.0, github.com/xuebinqin/U-2-Net). A foto não é mandada para nenhum serviço. */
export const SIZE = 320;
ort.env.wasm.wasmPaths = { wasm };
ort.env.wasm.numThreads = 1;
let ready: Promise<ort.InferenceSession> | undefined;
const open = () => (ready ??= ort.InferenceSession.create(model, { executionProviders: ['wasm'] }).catch((e: unknown) => { ready = undefined; throw e; }));

export async function findFoodIn(img: HTMLImageElement): Promise<Float32Array> {
  const session = await open(), canvas = document.createElement('canvas'), n = SIZE * SIZE;
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  const px = ctx.getImageData(0, 0, SIZE, SIZE).data, data = new Float32Array(3 * n), mean = [0.485, 0.456, 0.406], dev = [0.229, 0.224, 0.225];
  let most = 1;
  for (let i = 0; i < n * 4; i++) if (i % 4 < 3 && px[i] > most) most = px[i];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) data[k * n + i] = (px[i * 4 + k] / most - mean[k]) / dev[k];
  const out = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', data, [1, 3, SIZE, SIZE]) }))[session.outputNames[0]].data as Float32Array;
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < n; i++) { low = Math.min(low, out[i]); high = Math.max(high, out[i]); }
  return Float32Array.from({ length: n }, (_, i) => (out[i] - low) / (high - low || 1));
}
