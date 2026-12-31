/** Desenhos próprios em pixel art. Cada letra é uma cor; o ponto é transparente. */
const PALETTE: Record<string, string> = { o: '#8d5f69', p: '#eebcc8', l: '#f9dfe6', g: '#a9c3ab', y: '#f2dca6', k: '#6b6061', c: '#efe4da' };
const ART: Record<string, { name: string; rows: string[] }> = {
  tulipa: { name: 'Tulipa', rows: ['..o...o...o..', '.opo.opo.opo.', '.oppopppoppo.', '.oplppppplpo.', '.oplpppppppo.', '.opppppppppo.', '..opppppppo..', '...ooooooo...', '......g......', '..gg..g..gg..', '.gggg.g.gggg.', '..ggggggggg..', '....ggggg....', '......g......'] },
  laco: { name: 'Laço', rows: ['.oo.......oo.', 'oppoo...ooppo', 'oplppo.opplpo', 'oppppoooppppo', 'opppoopoopppo', 'oppppoooppppo', 'oplppo.opplpo', 'oppoo.o.ooppo', '.oo..opo..oo.', '....opopo....', '...opo.opo...', '...oo...oo...'] },
  coracao: { name: 'Coração', rows: ['..oo....oo..', '.oppo..oppo.', 'opllppoppppo', 'oplppppppppo', 'oppppppppppo', 'oppppppppppo', '.oppppppppo.', '..oppppppo..', '...oppppo...', '....oppo....', '.....oo.....'] },
  estrela: { name: 'Estrela', rows: ['.....oo.....', '.....oo.....', '....oyyo....', '....oyyo....', 'oooooyyooooo', 'oyyyyyyyyyyo', '.oyyyyyyyyo.', '..oyyyyyyo..', '..oyyyyyyo..', '.oyyyooyyyo.', '.oyoo..ooyo.', '.oo......oo.'] },
  gatinho: { name: 'Gatinho', rows: ['.o.........o.', 'opo.......opo', 'opco.....ocpo', 'occcoooooccco', 'occccccccccco', 'occkccccckcco', 'occkccccckcco', 'oppcccpcccppo', 'occcckkkcccco', '.occccccccco.', '..ooooooooo..'] },
  lua: { name: 'Lua', rows: ['....oooo....', '..ooyyo.....', '.oyyyo......', '.oyyo....o..', 'oyyyo...oyo.', 'oyyyo....o..', 'oyyyyo......', '.oyyyyo...o.', '.oyyyyyooyo.', '..ooyyyyoo..', '....oooo....'] },
};
export const STICKERS = Object.entries(ART).map(([id, a]) => [id, a.name] as const);
export function Pixel({ name }: { name?: string }) {
  const { rows } = ART[name ?? ''] ?? ART.tulipa;
  return <svg className="pixel" viewBox={`0 0 ${rows[0].length} ${rows.length}`} shapeRendering="crispEdges" aria-hidden="true">{rows.flatMap((r, y) => [...r].map((c, x) => PALETTE[c] && <rect key={`${x},${y}`} x={x} y={y} width="1" height="1" fill={PALETTE[c]} />))}</svg>;
}
