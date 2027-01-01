import { useEffect, useRef, useState } from 'react';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { goodCode } from '../core/food';
import { Button } from '../ui/kit';

// O leitor vem do próprio site. O Safari do iPhone não tem um leitor de código pronto.
prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm : prefix + path) } });
const codeIn = async (image: Blob | ImageData) => (await readBarcodes(image, { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 })).map((r) => r.text).find(goodCode);

/** Câmera ao vivo; se ela não abrir, dá para tirar uma foto do código. A imagem não sai do aparelho. */
export default function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(onCode);
  done.current = onCode;
  const [say, setSay] = useState('Abrindo a câmera');
  const [live, setLive] = useState(true);
  useEffect(() => {
    let stream: MediaStream | undefined, over = false, timer = 0;
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const look = async () => {
      const v = video.current;
      if (over) return;
      if (v?.videoWidth) {
        const k = Math.min(1, 1280 / v.videoWidth);
        canvas.width = v.videoWidth * k; canvas.height = v.videoHeight * k;
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const code = await codeIn(ctx.getImageData(0, 0, canvas.width, canvas.height)).catch(() => undefined);
        if (over) return;
        if (code) { over = true; done.current(code); return; }
      }
      timer = window.setTimeout(look, 180);
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (over) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current!.srcObject = stream;
        await video.current!.play().catch(() => undefined);
        setSay('Aponte para o código de barras');
        void look();
      } catch { if (!over) { setLive(false); setSay('A câmera não abriu. Tire uma foto do código ou digite os números.'); } }
    })();
    return () => { over = true; window.clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  const photo = async (f?: File) => {
    if (!f) return;
    setSay('Lendo a foto');
    const code = await codeIn(f).catch(() => undefined);
    if (code) done.current(code); else setSay('Não achei o código nessa foto. Tente mais de perto, ou digite os números.');
    if (input.current) input.current.value = '';
  };
  return <div className="scan">{live && <video ref={video} playsInline muted />}<p role="status">{say}</p><Button onClick={() => input.current?.click()}>Usar uma foto</Button><input ref={input} type="file" accept="image/*" hidden onChange={(e) => photo(e.target.files?.[0])} /></div>;
}
