// Exportação de acertos em PDF (jsPDF) e imagem PNG (canvas), pronta para compartilhar no WhatsApp.
import { fmtMoney, settlementSentence, type SettlementCalc } from '@/domain/finance';
import { fmtDate, today } from '@/domain/dates';

export interface SettlementDoc {
  person: string;
  generatedAt: string; // ISODate
  theyOweItems: { description: string; amount: number; date?: string }[];
  iOweItems: { description: string; amount: number; date?: string }[];
  calc: SettlementCalc;
}

const PINK: [number, number, number] = [185, 111, 145];
const INK: [number, number, number] = [40, 35, 43];
const MUTED: [number, number, number] = [130, 119, 128];

export async function settlementPDF(doc: SettlementDoc): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 18;
  let y = 20;
  pdf.setFillColor(247, 232, 239);
  pdf.rect(0, 0, W, 42, 'F');
  pdf.setTextColor(...PINK);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('ACERTO DE CONTAS', M, y);
  y += 9;
  pdf.setTextColor(...INK);
  pdf.setFontSize(20);
  pdf.text(doc.person, M, y);
  y += 7;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(...MUTED);
  pdf.text(`Gerado em ${fmtDate(doc.generatedAt)}`, M, y);
  y = 56;

  // resultado
  pdf.setDrawColor(233, 184, 204);
  pdf.setFillColor(255, 255, 255);
  pdf.roundedRect(M, y - 8, W - 2 * M, 30, 4, 4, 'FD');
  pdf.setFontSize(10);
  pdf.setTextColor(...MUTED);
  pdf.text('Resultado final', M + 6, y);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.setTextColor(...INK);
  pdf.text(doc.calc.direction === 'quite' ? 'Quites' : fmtMoney(Math.abs(doc.calc.net)), M + 6, y + 10);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10.5);
  pdf.setTextColor(...PINK);
  pdf.text(settlementSentence(doc.person, doc.calc).replace('para você', 'para mim').replace(/^Você precisa/, 'Eu preciso'), M + 6, y + 17);
  y += 34;

  const section = (title: string, items: SettlementDoc['theyOweItems'], total: number) => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.setTextColor(...INK);
    pdf.text(title, M, y);
    pdf.text(fmtMoney(total), W - M, y, { align: 'right' });
    y += 3;
    pdf.setDrawColor(238, 227, 232);
    pdf.line(M, y, W - M, y);
    y += 6;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10.5);
    if (!items.length) {
      pdf.setTextColor(...MUTED);
      pdf.text('Nenhum lançamento.', M, y);
      y += 7;
    }
    for (const it of items) {
      if (y > 275) { pdf.addPage(); y = 20; }
      pdf.setTextColor(...INK);
      const desc = pdf.splitTextToSize(it.description, 120);
      pdf.text(desc, M, y);
      if (it.date) { pdf.setTextColor(...MUTED); pdf.text(fmtDate(it.date), M + 125, y); }
      pdf.setTextColor(...INK);
      pdf.text(fmtMoney(it.amount), W - M, y, { align: 'right' });
      y += 6 * desc.length + 1;
    }
    y += 6;
  };
  section(`${doc.person} deve para mim`, doc.theyOweItems, doc.calc.theyOwe);
  section(`Eu devo para ${doc.person}`, doc.iOweItems, doc.calc.iOwe);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(...INK);
  pdf.text('Diferença final', M, y);
  pdf.text(fmtMoney(Math.abs(doc.calc.net)), W - M, y, { align: 'right' });
  y += 12;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...MUTED);
  pdf.text('Documento gerado pelo organizador pessoal juki. Os lançamentos originais continuam registrados no histórico.', M, Math.min(y, 287));
  return pdf.output('blob');
}

export async function settlementImage(doc: SettlementDoc): Promise<Blob> {
  const W = 1080;
  const rows = doc.theyOweItems.length + doc.iOweItems.length;
  const H = 760 + rows * 58;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const font = (w: number, s: number) => `${w} ${s}px Inter, 'Inter Variable', system-ui, sans-serif`;
  g.fillStyle = '#FAF8F9';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#F7E8EF';
  g.fillRect(0, 0, W, 230);
  g.fillStyle = '#B96F91';
  g.font = font(700, 28);
  g.fillText('ACERTO DE CONTAS', 64, 84);
  g.fillStyle = '#28232B';
  g.font = font(700, 56);
  g.fillText(doc.person, 64, 152);
  g.fillStyle = '#827780';
  g.font = font(400, 28);
  g.fillText(`Gerado em ${fmtDate(doc.generatedAt)}`, 64, 196);

  // cartão de resultado
  const round = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  g.fillStyle = '#FFFFFF';
  round(48, 262, W - 96, 190, 28);
  g.fill();
  g.strokeStyle = '#E9B8CC';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = '#827780';
  g.font = font(500, 28);
  g.fillText('Resultado final', 88, 318);
  g.fillStyle = '#28232B';
  g.font = font(700, 64);
  g.fillText(doc.calc.direction === 'quite' ? 'Quites' : fmtMoney(Math.abs(doc.calc.net)), 88, 392);
  g.fillStyle = '#B96F91';
  g.font = font(600, 28);
  g.fillText(settlementSentence(doc.person, doc.calc).replace('para você', 'para mim').replace(/^Você precisa/, 'Eu preciso'), 88, 432);

  let y = 520;
  const section = (title: string, items: SettlementDoc['theyOweItems'], total: number) => {
    g.fillStyle = '#28232B';
    g.font = font(700, 32);
    g.fillText(title, 64, y);
    g.textAlign = 'right';
    g.fillText(fmtMoney(total), W - 64, y);
    g.textAlign = 'left';
    y += 20;
    g.fillStyle = '#EEE3E8';
    g.fillRect(64, y, W - 128, 3);
    y += 46;
    g.font = font(400, 28);
    for (const it of items) {
      g.fillStyle = '#28232B';
      const text = it.description.length > 42 ? it.description.slice(0, 41) + '…' : it.description;
      g.fillText(text, 64, y);
      g.textAlign = 'right';
      g.fillText(fmtMoney(it.amount), W - 64, y);
      g.textAlign = 'left';
      y += 58;
    }
    if (!items.length) { g.fillStyle = '#827780'; g.fillText('Nenhum lançamento.', 64, y); y += 58; }
    y += 30;
  };
  section(`${doc.person} deve para mim`, doc.theyOweItems, doc.calc.theyOwe);
  section(`Eu devo para ${doc.person}`, doc.iOweItems, doc.calc.iOwe);
  return new Promise((resolve) => c.toBlob((b) => resolve(b!), 'image/png'));
}

/** Compartilha (quando suportado, ex.: celular → WhatsApp) ou baixa o arquivo. */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<'compartilhado' | 'baixado'> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return 'compartilhado';
    } catch {
      /* cancelado: cai no download */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'baixado';
}

export function settlementFilename(person: string, ext: 'pdf' | 'png') {
  const slug = person.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  return `acerto-${slug}-${today()}.${ext}`;
}
