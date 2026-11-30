import { getTile, type GameOptions } from '../engine';
import { TilePreview } from './Board';

/** Qué es cada cosa que aparece en una loseta y cómo se puntúa. */
const PARTS: Record<string, { icon: string; title: string; text: (o: GameOptions) => string }> = {
  city: { icon: '🏰', title: 'Ciudad (caballero)', text: () =>
    'Rodeada de murallas. Se cierra cuando no le quedan huecos. Cerrada: 2 puntos por loseta. Sin cerrar al final: 1 por loseta.' },
  shield: { icon: '🛡️', title: 'Escudo', text: () => 'Suma 2 puntos extra a su ciudad cerrada (1 si queda sin cerrar).' },
  cathedral: { icon: '⛪', title: 'Catedral', text: () => 'La ciudad cerrada vale 3 por loseta y por escudo… pero si queda sin cerrar al final vale 0.' },
  goods: { icon: '📦', title: 'Mercancía (vino, trigo o tela)', text: () =>
    'Cuando se cierra esta ciudad, las fichas se las lleva quien puso la última loseta, aunque no tenga caballeros. Al final, el que más tiene de cada tipo suma 10.' },
  road: { icon: '🛤️', title: 'Camino (ladrón)', text: () =>
    'Se cierra cuando sus dos puntas terminan en un cruce, una ciudad, un monasterio o se une consigo mismo. Vale 1 punto por loseta (cerrado o al final).' },
  inn: { icon: '🍺', title: 'Posada', text: () => 'El camino cerrado vale 2 por loseta… pero si queda sin cerrar al final vale 0.' },
  monastery: { icon: '⛪', title: 'Monasterio (monje) — es la iglesia', text: (o) =>
    `Se completa cuando tiene las 8 losetas de alrededor: 9 puntos. Al final: 1 + 1 por cada loseta vecina.${o.abbot ? ' También puede ir el abad.' : ''}` },
  garden: { icon: '🌷', title: 'Jardín (solo el abad)', text: (o) =>
    o.abbot ? 'Funciona como un monasterio pero solo para el abad: 9 puntos rodeado. Podés retirar al abad antes y cobrar lo que valga en ese momento.'
      : 'Solo sirve con la expansión del Abad (está apagada).' },
  field: { icon: '🌾', title: 'Campo (granjero, acostado)', text: (o) =>
    o.farmers ? 'Los granjeros se quedan hasta el final. Al terminar: 3 puntos por cada ciudad cerrada que toque el campo.' : 'Los granjeros están apagados en esta partida.' },
  innerField: { icon: '🌳', title: 'Campo interior', text: () => 'Un campo encerrado por la ciudad. Acepta granjero y toca a esa ciudad.' },
  river: { icon: '🌊', title: 'Río', text: () => 'No se ponen seguidores. Separa los campos. Se arma primero, desde el nacimiento hasta el lago.' },
  village: { icon: '🏘️', title: 'Cruce o aldea', text: () => 'Los caminos terminan acá: cada uno es un camino distinto.' },
};

export function TileInfo({ tileId, options, onClose }: { tileId: string; options: GameOptions; onClose: () => void }) {
  const def = getTile(tileId).def;
  const segs = def.segments;
  const keys = new Set<string>();
  for (const s of segs) {
    if (s.type === 'field' && !s.points.length) keys.add('innerField');
    else keys.add(s.type);
    if (s.shield) keys.add('shield');
    if (s.cathedral) keys.add('cathedral');
    if (s.goods) keys.add('goods');
    if (s.inn) keys.add('inn');
  }
  if (segs.filter((s) => s.type === 'road' && s.points.length === 1).length >= 3 || tileId === 'ic.I') keys.add('village');
  const order = ['monastery', 'garden', 'city', 'shield', 'cathedral', 'goods', 'road', 'inn', 'village', 'river', 'field', 'innerField'];
  return (
    <div className="tile-info">
      <div className="ti-head"><b>{def.name}</b><button className="link" onClick={onClose}>cerrar</button></div>
      <ul>
        {order.filter((k) => keys.has(k)).map((k) => (
          <li key={k}><span className="ti-icon">{PARTS[k].icon}</span><span><b>{PARTS[k].title}</b><br />{PARTS[k].text(options)}</span></li>
        ))}
      </ul>
      <p className="muted small">Tip: doble clic sobre cualquier loseta del tablero para ver qué es.</p>
    </div>
  );
}

/** Ayuda general: cómo se juega y cómo se suma. */
export function HelpPanel({ options, onClose }: { options: GameOptions; onClose: () => void }) {
  return (
    <div className="help-overlay" onClick={onClose}>
      <div className="help" onClick={(e) => e.stopPropagation()}>
        <div className="ti-head"><h2>Cómo se juega</h2><button className="link" onClick={onClose}>cerrar ✕</button></div>
        <ol>
          <li><b>Colocá la loseta</b> que te tocó al lado de otra, haciendo coincidir todos los bordes (ciudad con ciudad, camino con camino, campo con campo). Rotá con <kbd>R</kbd>.</li>
          <li><b>Si querés, poné un seguidor</b> en una parte de esa loseta que no tenga dueño (aunque sea lejos).</li>
          <li><b>Se puntúa</b> todo lo que se cerró: cobra quien tiene más seguidores ahí (si empatan, cobran todos) y los seguidores vuelven.</li>
        </ol>
        <h3>Cuánto vale cada cosa</h3>
        <table>
          <thead><tr><th></th><th>Cerrado</th><th>Al final (sin cerrar)</th></tr></thead>
          <tbody>
            <tr><td>🛤️ Camino</td><td>1 por loseta</td><td>1 por loseta</td></tr>
            <tr><td>🏰 Ciudad</td><td>2 por loseta + 2 por escudo</td><td>1 por loseta + 1 por escudo</td></tr>
            <tr><td>⛪ Monasterio (la iglesia)</td><td>9</td><td>1 + vecinas</td></tr>
            {options.farmers && <tr><td>🌾 Campo</td><td>—</td><td>3 por ciudad cerrada que toque</td></tr>}
            {options.innsCathedrals && <tr><td>🍺 Camino con posada</td><td>2 por loseta</td><td>0</td></tr>}
            {options.innsCathedrals && <tr><td>⛪ Ciudad con catedral</td><td>3 por loseta y escudo</td><td>0</td></tr>}
            {options.tradersBuilders && <tr><td>📦 Mercancías</td><td>para quien cierra la ciudad</td><td>+10 al que más tiene de cada una</td></tr>}
          </tbody>
        </table>
        <h3>Figuras</h3>
        <ul className="figs">
          <li><b>Seguidor</b>: ladrón en caminos, caballero en ciudades, monje en monasterios, granjero en campos.</li>
          {options.largeMeeple && <li><b>Seguidor grande</b>: cuenta como 2 para ver quién tiene más.</li>}
          {options.abbot && <li><b>Abad</b>: solo en monasterios o jardines. En vez de poner seguidor, podés retirarlo y cobrar lo que valga en ese momento.</li>}
          {options.tradersBuilders && <li><b>Constructor</b>: se pone en un camino o ciudad donde ya tenés un seguidor. Cada vez que agrandás esa construcción, jugás otra loseta (una vez por turno).</li>}
          {options.tradersBuilders && <li><b>Cerdo</b>: en un campo donde ya tenés granjero. Al final, ese campo te da 4 por ciudad en vez de 3.</li>}
        </ul>
        <h3>Losetas de ejemplo</h3>
        <div className="examples">
          {['base.B', 'base.E', 'base.U', 'base.W'].map((t) => <TilePreview key={t} tileId={t} rot={0} size={90} />)}
        </div>
        <p className="muted small">Iglesia = monasterio · Muralla con casas = ciudad · Camino de tierra = camino · Pasto = campo.</p>
      </div>
    </div>
  );
}
