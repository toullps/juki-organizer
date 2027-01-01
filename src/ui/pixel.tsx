/** Desenhos próprios em pixel art. Cada letra é uma cor; o ponto é transparente. */
const PALETTE: Record<string, string> = { o: '#8d5f69', p: '#eebcc8', l: '#f9dfe6', g: '#a9c3ab', y: '#f2dca6', k: '#6b6061', c: '#efe4da', b: '#b9d0e6', v: '#cfc3e8', w: '#fffdfb' };
const ART: Record<string, { name: string; rows: string[] }> = {
  tulipa: { name: 'Tulipa', rows: ['..o...o...o..', '.opo.opo.opo.', '.oppopppoppo.', '.oplppppplpo.', '.oplpppppppo.', '.opppppppppo.', '..opppppppo..', '...ooooooo...', '......g......', '..gg..g..gg..', '.gggg.g.gggg.', '..ggggggggg..', '....ggggg....', '......g......'] },
  laco: { name: 'Laço', rows: ['.oo.......oo.', 'oppoo...ooppo', 'oplppo.opplpo', 'oppppoooppppo', 'opppoopoopppo', 'oppppoooppppo', 'oplppo.opplpo', 'oppoo.o.ooppo', '.oo..opo..oo.', '....opopo....', '...opo.opo...', '...oo...oo...'] },
  coracao: { name: 'Coração', rows: ['..oo....oo..', '.oppo..oppo.', 'opllppoppppo', 'oplppppppppo', 'oppppppppppo', 'oppppppppppo', '.oppppppppo.', '..oppppppo..', '...oppppo...', '....oppo....', '.....oo.....'] },
  estrela: { name: 'Estrela', rows: ['.....oo.....', '.....oo.....', '....oyyo....', '....oyyo....', 'oooooyyooooo', 'oyyyyyyyyyyo', '.oyyyyyyyyo.', '..oyyyyyyo..', '..oyyyyyyo..', '.oyyyooyyyo.', '.oyoo..ooyo.', '.oo......oo.'] },
  gatinho: { name: 'Gatinho', rows: ['.o.........o.', 'opo.......opo', 'opco.....ocpo', 'occcoooooccco', 'occccccccccco', 'occkccccckcco', 'occkccccckcco', 'oppcccpcccppo', 'occcckkkcccco', '.occccccccco.', '..ooooooooo..'] },
  show: { name: 'Lightstick', rows: ['...ooooo...', '..oyyyyyo..', '.oywyyyyyo.', 'oyyppyppyyo', 'oyypppppyyo', 'oyyypppyyyo', 'oyyyypyyyyo', '.oyyyyyyyo.', '..ooooooo..', '...ovvvo...', '....ovo....', '....ovo....', '....ovo....', '....ooo....'] },
  release: { name: 'Disco', rows: ['....ooooo....', '..oovvvvwoo..', '.ovvvvvwwwvo.', '.ovvvvvwwvvo.', 'ovvvvooovvvvo', 'ovvvo...ovvvo', 'ovvvo...ovvvo', 'ovvvvooovvvvo', '.ovwwvvvvvvo.', '.owwwvvvvvvo.', '..oowvvvvoo..', '....ooooo....'] },
  tv: { name: 'Televisão', rows: ['...o.....o...', '....o...o....', '.....o.o.....', 'ooooooooooooo', 'occcccccccpco', 'ocbbbbbbbccco', 'ocbwbbbbbcpco', 'ocbbwbbbbccco', 'ocbbbbbbbcpco', 'ocbbbbbbbccco', 'occccccccccco', 'ooooooooooooo', '..oo.....oo..'] },
  mag: { name: 'Revista', rows: ['.ooooooooooo.', '.opppppppppo.', '.owwwwwwwwwo.', '.opppppppppo.', '.oppcccccppo.', '.oppckckcppo.', '.oppcccccppo.', '.opppcccpppo.', '.opwwwwwwwpo.', '.opppppppppo.', '.opwwwwpppwo.', '.ooooooooooo.'] },
  event: { name: 'Troféu', rows: ['..ooooooooo..', 'oooyywyyyyooo', 'o.oyywyyyyo.o', 'o.oyywyyyyo.o', '.oooyyyyyooo.', '....oyyyo....', '.....oyo.....', '.....oyo.....', '....ooooo....', '...occccco...', '...ooooooo...'] },
  bday: { name: 'Bolo', rows: ['......y......', '......y......', '......b......', '......b......', '..ooooooooo..', '.olllllllllo.', '.olplplplplo.', '.opppppppppo.', 'ooooooooooooo', 'occccccccccco', 'opcpcpcpcpcpo', 'ooooooooooooo'] },
  morcego: { name: 'Morcego', rows: ['o.............o', 'oo...o...o...oo', 'ooo..oo.oo..ooo', 'oooo.ooooo.oooo', 'ooooookokoooooo', 'ooooooooooooooo', 'o.ooooooooooo.o', '...o.ooooo.o...', '......ooo......', '.......o.......'] },
  caveira: { name: 'Caveira', rows: ['...ccccccc...', '..ccccccccc..', '.ccccccccccc.', '.cc..ccc..cc.', '.cc..ccc..cc.', '.ccccc.ccccc.', '..cccc.cccc..', '...ccccccc...', '...c.c.c.c...', '...c.c.c.c...'] },
  rosa: { name: 'Rosa', rows: ['...ooooo...', '..opppppo..', '.oppooopop.', '.opoppopoo.', '.opopoopoo.', '.oppoooppo.', '..opppppo..', '...ooooo...', '.....g.....', '.gg..g.....', '..ggg.gg...', '.....ggg...', '.....g.....', '.....g.....'] },
  vela: { name: 'Vela', rows: ['...y...', '..yy...', '..ypy..', '..ypy..', '...k...', '.ccccc.', '.ccccc.', '.ccccc.', '.ccccc.', '.ccccc.', '.ccccc.', 'ooooooo'] },
  lua: { name: 'Lua', rows: ['....oooo....', '..ooyyo.....', '.oyyyo......', '.oyyo....o..', 'oyyyo...oyo.', 'oyyyo....o..', 'oyyyyo......', '.oyyyyo...o.', '.oyyyyyooyo.', '..ooyyyyoo..', '....oooo....'] },
};
export const pixelRows = (name: string) => ART[name]?.rows ?? [];
export const STICKERS = Object.entries(ART).map(([id, a]) => [id, a.name] as const);
export const PixelCells = ({ rows }: { rows: string[] }) => <>{rows.flatMap((r, y) => [...r].map((c, x) => PALETTE[c] && <rect key={`${x},${y}`} x={x} y={y} width="1" height="1" style={{ fill: `var(--pa-${c}, ${PALETTE[c]})` }} />))}</>;
export function Pixel({ name }: { name?: string }) {
  const { rows } = ART[name ?? ''] ?? ART.tulipa;
  return <svg className="pixel" viewBox={`0 0 ${rows[0].length} ${rows.length}`} shapeRendering="crispEdges" aria-hidden="true"><PixelCells rows={rows} /></svg>;
}
