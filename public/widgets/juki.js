// juki-widgets
// Os cartões do pearl para o app Scriptable. Este arquivo é público e não tem nenhum dado: a chave fica só no iPhone.
// Quem colou o código antes da troca de nome tem o atalho chamado "Anotar no Juki", e ele precisa continuar abrindo.
module.exports = async ({ CHAVE, SITE, ATALHO = 'Anotar no Juki' }) => {
  const fm = FileManager.local();
  const file = (n) => fm.joinPath(fm.documentsDirectory(), `juki-${n}.json`);
  const load = (n, or) => { try { return fm.fileExists(file(n)) ? JSON.parse(fm.readString(file(n))) : or; } catch (e) { return or; } };
  const keep = (n, v) => { try { fm.writeString(file(n), JSON.stringify(v)); } catch (e) { /* sem espaço: segue sem guardar */ } };
  const state = load('estado', {});
  const NAMES = { agora: 'Uma coisa agora', cuidados: 'Cuidados', hoje: 'Hoje', semana: 'Semana', kpop: 'K-pop', dinheiro: 'Dinheiro', conferir: 'Para conferir', desejo: 'Um desejo', continuar: 'Continuar', recado: 'Recado', frase: 'Frase', foto: 'Foto', us: 'us', plano: 'Próximo plano' };
  const PAGE = { cuidados: '/habitos', hoje: '/', agora: '/', semana: '/agenda', kpop: '/kpop', dinheiro: '/dinheiro', conferir: '/dinheiro', desejo: '/wishlist', continuar: '/biblioteca', us: '/us', plano: '/us/planos' };

  /* ---------- conversa com o pearl ---------- */
  const ask = async (body, image) => {
    const r = new Request(`${SITE}/api/porta`);
    r.method = 'POST'; r.timeoutInterval = 15;
    r.headers = { Authorization: `Bearer ${CHAVE}`, 'Content-Type': 'application/json' };
    r.body = JSON.stringify(body);
    if (image) { const pic = await r.loadImage(); if (r.response.statusCode !== 200) throw new Error('imagem'); return pic; }
    const text = await r.loadString();
    if (r.response.statusCode !== 200) throw new Error(text.slice(0, 160));
    return body.tela || body.o === 'tela' ? JSON.parse(text) : text;
  };
  let trouble = '';
  /** Sem internet, vale o último que chegou, só se ainda for do mesmo dia. */
  const board = async () => {
    try { const b = await ask({ o: 'tela' }); keep('tela', b); return b; } catch (e) {
      trouble = String(e.message || e);
      const old = load('tela'); return old && new Date(old.at).toDateString() === new Date().toDateString() ? old : undefined;
    }
  };
  const act = async (a) => {
    if (a.o === 'outra') { state.skip = [...(state.skip || []).filter((s) => s.until > Date.now()), { key: a.id, until: Date.now() + 2 * 3600000 }].slice(-20); keep('estado', state); return undefined; }
    const b = await ask({ ...a, tela: '1' });
    if (b && b.v) { keep('tela', b); return b; }
    return undefined;
  };

  /* ---------- visual ---------- */
  const goth = (b) => !!(b && b.goth);
  const C = (b) => {
    const two = (l, d) => (goth(b) ? new Color(d) : Color.dynamic(new Color(l), new Color(d)));
    return goth(b)
      ? { bg: new Color('#121010'), ink: new Color('#ece5e3'), soft: new Color('#9c9290'), line: new Color('#2a2323'), pill: new Color('#241a1b'), mark: new Color('#c22a3a'), onMark: new Color('#ffffff') }
      : { bg: two('#ffffff', '#1c1c1e'), ink: two('#2b2b2e', '#f2f2f4'), soft: two('#8b8b91', '#98989f'), line: two('#ececef', '#323236'), pill: two('#f5f5f7', '#2a2a2d'), mark: two('#f6d3de', '#6d4a55'), onMark: two('#5b2f3d', '#ffe9f0') };
  };
  const text = (at, t, size, color, o = {}) => {
    const x = at.addText(String(t));
    x.font = o.bold ? Font.semiboldSystemFont(size) : Font.systemFont(size);
    x.textColor = color; x.lineLimit = o.lines || 1; x.minimumScaleFactor = o.fit ? 0.7 : 1;
    if (o.center) x.centerAlignText();
    return x;
  };
  const row = (at, o = {}) => { const s = at.addStack(); if (o.down) s.layoutVertically(); else s.centerAlignContent(); s.spacing = o.gap === undefined ? 6 : o.gap; return s; };
  const me = encodeURIComponent(Script.name());
  const runUrl = (a) => `scriptable:///run/${me}?${Object.entries(a).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
  /** Toque direto só depois de provado neste iPhone; antes disso, o toque passa pelo Scriptable. */
  const tap = (s, title, a) => { if (state.direct && s.setAction) s.setAction(title, { id: JSON.stringify(a) }); else s.url = runUrl(a); };
  const pill = (at, title, a, k, strong) => {
    const s = at.addStack(); s.setPadding(5, 11, 5, 11); s.cornerRadius = 11; s.centerAlignContent();
    s.backgroundColor = strong ? k.mark : k.pill; text(s, title, 11, strong ? k.onMark : k.ink); tap(s, title, a); return s;
  };
  const head = (w, b, k, title, right) => { const s = row(w); text(s, title, 11, k.soft); s.addSpacer(); if (right) text(s, right, 11, k.soft); else { const d = s.addStack(); d.size = new Size(6, 6); d.cornerRadius = 3; d.backgroundColor = k.mark; } w.addSpacer(7); };
  const nothing = (w, k, t) => { w.addSpacer(); text(w, t, 13, k.ink, { lines: 3 }); w.addSpacer(); };
  const picture = async (a) => { try { return await ask({ o: 'imagem', ...a }, true); } catch (e) { return undefined; } };

  /* ---------- cartões ---------- */
  const fresh = (b) => { const off = (state.skip || []).filter((s) => s.until > Date.now()).map((s) => s.key), left = b.now.filter((x) => !off.includes(x.key)); return left.length ? left : b.now; };
  const VIEWS = {
    agora(w, b, k, f) {
      const x = fresh(b)[0];
      head(w, b, k, 'Uma coisa agora');
      if (b.busy) return nothing(w, k, b.busy);
      if (!x) return nothing(w, k, 'Nada pedindo para agora.');
      text(w, x.title, 15, k.ink, { bold: true, lines: 3 });
      if (x.step) { w.addSpacer(3); text(w, x.care ? `${x.step} já conta` : x.step, 12, k.soft, { lines: 2 }); }
      w.addSpacer();
      const s = row(w);
      if (f === 'small' && !state.direct) { w.url = runUrl({ o: 'menu' }); text(s, 'Toque para marcar', 10, k.soft); return undefined; }
      pill(s, 'Feito', { o: 'feito', id: x.key }, k, true); pill(s, 'Outra', { o: 'outra', id: x.key }, k); s.addSpacer();
      return undefined;
    },
    cuidados(w, b, k, f) {
      head(w, b, k, 'Cuidados');
      if (!b.care.length) return nothing(w, k, 'Nenhum hábito para hoje.');
      const small = f === 'small', per = small ? 1 : 2, list = b.care.slice(0, small ? 4 : f === 'large' ? 8 : 6);
      if (small && !state.direct) w.url = runUrl({ o: 'menu', de: 'cuidados' });
      for (let i = 0; i < list.length; i += per) {
        const line = row(w, { gap: 8 });
        for (const h of list.slice(i, i + per)) {
          const s = line.addStack(); s.centerAlignContent(); s.spacing = 7; s.setPadding(small ? 3 : 6, 9, small ? 3 : 6, 9); s.cornerRadius = 10; s.backgroundColor = h.done ? k.mark : k.pill; s.size = new Size(small ? 126 : 144, small ? 23 : 29);
          const m = s.addImage(SFSymbol.named(h.done ? 'checkmark.circle.fill' : 'circle').image); m.imageSize = new Size(13, 13); m.tintColor = h.done ? k.onMark : k.soft;
          text(s, h.name, 12, h.done ? k.onMark : k.ink); s.addSpacer();
          if (h.target) text(s, `${h.amount}/${h.target}`, 10, h.done ? k.onMark : k.soft);
          if (!small || state.direct) tap(s, h.name, { o: 'cuidado', id: h.id, virar: '1' });
        }
        w.addSpacer(small ? 4 : 6);
      }
      w.addSpacer();
      return undefined;
    },
    hoje(w, b, k, f) {
      head(w, b, k, 'Hoje', b.today);
      const list = b.tasks.slice(0, f === 'small' ? 2 : f === 'large' ? 5 : 3);
      if (!list.length) text(w, b.any ? 'Tudo feito por hoje.' : 'Nenhuma tarefa para hoje.', 13, k.ink, { lines: 2 });
      for (const t of list) {
        const s = row(w, { gap: 8 }); s.setPadding(3, 0, 3, 0);
        const box = s.addStack(); box.size = new Size(20, 20); box.cornerRadius = 10; box.centerAlignContent(); box.backgroundColor = k.pill; box.borderColor = k.soft; box.borderWidth = 1;
        if (f !== 'small' || state.direct) tap(box, `Feito: ${t.title}`, { o: 'feito', id: t.key });
        text(s, t.title, 13, k.ink); s.addSpacer(); if (t.time) text(s, t.time, 11, k.soft);
      }
      w.addSpacer();
      if (b.next) { const s = row(w, { gap: 7 }); const d = s.addStack(); d.size = new Size(3, 24); d.cornerRadius = 1.5; d.backgroundColor = k.mark; const t = row(s, { down: true, gap: 0 }); text(t, b.next.title, 12, k.ink); text(t, b.next.when, 10, k.soft); s.addSpacer(); }
    },
    semana(w, b, k) {
      head(w, b, k, 'Semana');
      const W = 302, col = W / 7, days = row(w, { gap: 0 });
      b.week.forEach((d, i) => { const s = days.addStack(); s.layoutVertically(); s.size = new Size(col, 34); const a = s.addStack(); a.size = new Size(col, 13); text(a, d.name, 9, k.soft); const n = s.addStack(); n.size = new Size(20, 20); n.cornerRadius = 10; n.centerAlignContent(); if (!i) n.backgroundColor = k.mark; n.addSpacer(); text(n, d.n, 12, i ? k.ink : k.onMark, { bold: !i }); n.addSpacer(); });
      const bars = [], lanes = [];
      b.week.forEach((d, i) => d.items.forEach((x) => { const old = bars.find((y) => y.id === x.id && y.to === i - 1); if (old) old.to = i; else bars.push({ ...x, from: i, to: i }); }));
      // O nome de algo de um dia só ocupa duas colunas quando há lugar, para dar para ler.
      for (const x of bars) { x.end = Math.min(6, Math.max(x.to, x.from + 1)); x.start = x.from; let l = lanes.find((y) => y[y.length - 1].end < x.start); if (!l) lanes.push(l = []); l.push(x); }
      w.addSpacer(6);
      for (const l of lanes.slice(0, 8)) {
        const s = row(w, { gap: 0 }); let at = 0;
        for (const x of l) { const gap = x.start - at; if (gap) s.addSpacer(gap * col); const p = s.addStack(); p.size = new Size((x.end - x.start + 1) * col - 3, 26); p.setPadding(0, 6, 0, 4); p.cornerRadius = 6; p.centerAlignContent(); p.backgroundColor = x.event ? k.mark : k.pill; text(p, x.title, 11, x.event ? k.onMark : k.ink); p.addSpacer(); s.addSpacer(3); at = x.end + 1; }
        s.addSpacer(); w.addSpacer(4);
      }
      if (!lanes.length) nothing(w, k, 'Semana livre.');
      w.addSpacer();
    },
    kpop(w, b, k, f) {
      head(w, b, k, 'Vem aí no K-pop');
      if (!b.kpop.length) return nothing(w, k, 'Nada marcado por enquanto.');
      for (const x of b.kpop.slice(0, f === 'large' ? 5 : f === 'small' ? 2 : 3)) {
        const s = row(w, { gap: 8 }), t = row(s, { down: true, gap: 1 });
        text(t, x.who || x.name, 12, k.ink, { bold: true }); if (x.who) text(t, x.name, 11, k.soft); s.addSpacer();
        if (f !== 'small') text(s, [x.when, x.time].filter(Boolean).join(', '), 11, k.ink); else text(t, x.when, 10, k.ink);
        w.addSpacer(6);
      }
      w.addSpacer();
      return undefined;
    },
    dinheiro(w, b, k) { head(w, b, k, b.money.label); w.addSpacer(); text(w, b.money.value, 21, k.ink, { bold: true, fit: true }); w.addSpacer(3); text(w, 'até o fim do mês', 11, k.soft); w.addSpacer(); },
    conferir(w, b, k, f) {
      const x = b.bank.first;
      head(w, b, k, 'Para conferir', b.bank.count > 1 ? `${b.bank.count} novos` : '');
      if (!x) return nothing(w, k, 'Tudo conferido.');
      text(w, x.title, 14, k.ink, { bold: true, lines: 2 }); w.addSpacer(2);
      text(w, `${x.in ? 'Entrou ' : ''}${x.value}`, 13, k.ink, {}); w.addSpacer();
      const s = row(w);
      if (f === 'small' && !state.direct) { w.url = runUrl({ o: 'menu', de: 'conferir' }); text(s, 'Toque para conferir', 10, k.soft); return undefined; }
      pill(s, 'Está certo', { o: 'ok', id: x.id }, k, true); s.addSpacer();
      return undefined;
    },
    async desejo(w, b, k) {
      if (!b.wish) { head(w, b, k, 'Um desejo'); return nothing(w, k, 'A Wishlist está vazia.'); }
      const pic = await picture({ id: b.wish.id });
      if (pic) { const i = w.addImage(pic); i.imageSize = new Size(126, 74); i.applyFillingContentMode(); i.cornerRadius = 9; w.addSpacer(7); } else head(w, b, k, 'Um desejo');
      text(w, b.wish.title, 12, k.ink, { bold: true, lines: pic ? 2 : 4 }); w.addSpacer();
      if (b.wish.saved || b.wish.price) text(w, b.wish.saved ? `Guardado: ${b.wish.saved}` : b.wish.price, 11, k.soft);
      return undefined;
    },
    continuar(w, b, k) { head(w, b, k, 'Continuar'); if (!b.media) return nothing(w, k, 'Nada em andamento na Biblioteca.'); w.addSpacer(); text(w, b.media.title, 15, k.ink, { bold: true, lines: 3 }); if (b.media.sub) { w.addSpacer(3); text(w, b.media.sub, 12, k.soft, { lines: 2 }); } w.addSpacer(); return undefined; },
    recado(w, b, k) { head(w, b, k, 'Recado'); w.addSpacer(); text(w, b.memo || 'Escreva um Recado na tela Hoje do pearl.', 14, k.ink, { lines: 6 }); w.addSpacer(); },
    frase(w, b, k) { w.addSpacer(); text(w, b.phrase, 16, k.ink, { lines: 5, center: true }); w.addSpacer(); },
    async foto(w, b, k) { const pic = b.photo && (await picture({ id: b.photo })); if (pic) w.backgroundImage = pic; else { head(w, b, k, 'Foto'); nothing(w, k, 'Ponha um cartão de Foto na tela Hoje do pearl.'); } },
    async us(w, b, k, f) {
      const p = b.us && b.us.post;
      head(w, b, k, b.us ? b.us.name : 'us', p ? p.when : '');
      if (!b.us) return nothing(w, k, 'O us ainda não está ligado.');
      if (!p) return nothing(w, k, 'Nenhum recado por enquanto.');
      const s = row(w, { gap: 10 }), pic = p.photo && f !== 'small' ? await picture({ id: p.photo, us: '1' }) : undefined;
      if (pic) { const i = s.addImage(pic); i.imageSize = new Size(76, 76); i.applyFillingContentMode(); i.cornerRadius = 10; }
      text(s, p.text || 'Mandou uma foto', 14, k.ink, { lines: f === 'small' ? 4 : 3 }); s.addSpacer(); w.addSpacer();
      if (f === 'small' && !state.direct) return undefined;
      const r = row(w); for (const e of (goth(b) ? ['🖤', '🦇', '😂', '👀'] : ['💗', '🌷', '😂', '👀']).slice(0, f === 'small' ? 3 : 4)) pill(r, e, { o: 'reagir', id: p.id, texto: e }, k); r.addSpacer();
      return undefined;
    },
    plano(w, b, k) { const p = b.us && b.us.plan; head(w, b, k, 'Próximo plano'); if (!p) return nothing(w, k, 'Nenhum plano marcado.'); w.addSpacer(); text(w, p.title, 15, k.ink, { bold: true, lines: 3 }); w.addSpacer(3); text(w, p.when, 12, k.soft); w.addSpacer(); return undefined; },
  };
  /** Tela bloqueada: nunca dinheiro nem us, porque qualquer pessoa vê. */
  const lock = (w, b, f, kind) => {
    const done = b.care.filter((h) => h.done).length, white = Color.white();
    if (f === 'accessoryCircular') {
      w.addAccessoryWidgetBackground = true;
      if (kind === 'anotar') { const i = w.addImage(SFSymbol.named('square.and.pencil').image); i.imageSize = new Size(24, 24); i.tintColor = white; i.centerAlignImage(); w.url = 'shortcuts://run-shortcut?name=' + encodeURIComponent(ATALHO); return; }
      const s = w.addStack(); s.addSpacer(); if (s.addProgress) { const r = s.addProgress(b.care.length ? (done / b.care.length) * 100 : 0, { style: 'circular' }); r.centerAlignContent(); const h = r.addImage(SFSymbol.named('heart.fill').image); h.imageSize = new Size(13, 13); h.tintColor = white; } else { const h = s.addImage(SFSymbol.named(done && done === b.care.length ? 'heart.fill' : 'heart').image); h.imageSize = new Size(22, 22); h.tintColor = white; } s.addSpacer(); return;
    }
    if (f === 'accessoryInline') { w.addText(b.next ? `${b.next.title}, ${b.next.short}` : 'Agenda livre'); return; }
    text(w, b.next ? b.next.when : 'Agenda', 12, white); text(w, b.next ? b.next.title : 'Nada marcado', 14, white, { bold: true, lines: 2 });
  };

  const draw = async (kind, f, b) => {
    const w = new ListWidget(), k = C(b);
    w.refreshAfterDate = new Date(Date.now() + 20 * 60000);
    if (String(f).startsWith('accessory')) { if (b) lock(w, b, f, kind); else w.addText('pearl'); return w; }
    w.backgroundColor = k.bg; w.setPadding(15, 16, 14, 16);
    if (kind === 'teste') {
      text(w, 'Toque direto', 13, k.ink, { bold: true }); w.addSpacer(4);
      text(w, state.direct ? 'Funciona neste iPhone. Pode trocar este cartão por outro.' : 'Toque no botão. Se esta frase mudar, os botões funcionam sem abrir nada.', 12, k.soft, { lines: 4 }); w.addSpacer();
      if (!state.direct) { const s = w.addStack(); s.setPadding(6, 12, 6, 12); s.size = new Size(90, 28); s.cornerRadius = 12; s.centerAlignContent(); s.backgroundColor = k.mark; s.addSpacer(); text(s, 'Testar', 12, k.onMark); s.addSpacer(); if (s.setAction) s.setAction('Testar', { id: '{"o":"teste"}' }); }
      return w;
    }
    if (!b) { nothing(w, k, trouble || 'Sem internet agora.'); return w; }
    const page = PAGE[kind];
    if (page) w.url = SITE + page;
    await VIEWS[kind](w, b, k, f);
    return w;
  };
  const kindOf = (t) => { const s = String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return s === 'teste' || s === 'anotar' ? s : NAMES[s] ? s : Object.keys(NAMES).find((n) => s && NAMES[n].toLowerCase().includes(s)) || 'agora'; };

  /* ---------- quando roda ---------- */
  if (config.runsInWidget || config.runsInAccessoryWidget) {
    const a = args.widgetAction;
    let b;
    if (a && a.id) {
      if (!state.direct) { state.direct = true; keep('estado', state); }
      try { const what = JSON.parse(a.id); if (what.o !== 'teste') b = await act(what); } catch (e) { trouble = String(e.message || e); }
    }
    const kind = kindOf(args.widgetParameter);
    Script.setWidget(await draw(kind, config.widgetFamily || 'small', b || (kind === 'teste' ? undefined : await board())));
    return Script.complete();
  }
  const tell = async (t) => { const a = new Alert(); a.title = 'pearl'; a.message = t; a.addAction('Ok'); await a.presentAlert(); };
  const pick = async (title, message, options) => { const a = new Alert(); a.title = title; if (message) a.message = message; options.forEach(([n]) => a.addAction(n)); a.addCancelAction('Fechar'); const i = await a.presentSheet(); return i < 0 ? undefined : options[i][1]; };
  const q = args.queryParameters || {};
  try {
    let what = q.o ? q : undefined;
    if (q.o === 'menu') {
      const b = await board();
      if (!b) return await tell(trouble);
      const x = fresh(b)[0], g = b.bank.first;
      what = q.de === 'cuidados' ? await pick('Cuidados', '', b.care.map((h) => [`${h.done ? '✓ ' : ''}${h.name}`, { o: 'cuidado', id: h.id, virar: '1' }]))
        : q.de === 'conferir' ? g && (await pick(g.title, g.value, [['Está certo', { o: 'ok', id: g.id }]]))
          : x && (await pick(x.title, x.step || '', [['Feito', { o: 'feito', id: x.key }], ['Outra', { o: 'outra', id: x.key }]]));
      if (!what) return Script.complete();
    }
    if (what) {
      const { openEditor, scriptName, ...clean } = what;
      const b = await act(clean);
      if (b && b.say) await tell(b.say);
      return Script.complete();
    }
    const kind = await pick('pearl', 'Escolha um cartão para ver como fica. Na tela de início, escreva o nome dele em Parameter.', [...Object.entries(NAMES).map(([id, n]) => [n, id]), ['Conferir a ligação', 'ligacao']]);
    if (kind === 'ligacao') { const b = await board(); await tell(b && !trouble ? `Tudo certo. Hoje é ${b.today}.` : trouble); } else if (kind) {
      const f = kind === 'semana' ? 'large' : ['cuidados', 'hoje', 'kpop', 'us'].includes(kind) ? 'medium' : 'small', w = await draw(kind, f, await board());
      await (f === 'large' ? w.presentLarge() : f === 'medium' ? w.presentMedium() : w.presentSmall());
    }
  } catch (e) { await tell(String(e.message || e)); }
  return Script.complete();
};
