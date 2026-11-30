import { allTiles } from '../engine';
import { ArtDefs, TileArt } from './art/TileArt';
import { tileLayout } from './art/layout';

const DOT: Record<string, string> = { city: '#c0392b', road: '#7f6a3a', field: '#2e7d32', monastery: '#6a1b9a', garden: '#ad1457', river: '#1565c0' };

/** Galería de todas las losetas (abrir con #losetas). Los puntos muestran dónde va cada seguidor. */
export function Gallery() {
  const tiles = allTiles();
  return (
    <div className="gallery">
      <h1>Losetas de Agartha</h1>
      <p><a href="#">← Volver</a> · {tiles.reduce((n, t) => n + t.def.count, 0)} losetas en {tiles.length} tipos</p>
      <div className="grid">
        {tiles.map((t) => {
          const l = tileLayout(t.def.id);
          return (
            <figure key={t.def.id} style={{ width: location.hash.includes("grande") ? 300 : 150 }}>
              <svg width={location.hash.includes("grande") ? 300 : 150} height={location.hash.includes("grande") ? 300 : 150} viewBox="-4 -4 108 108">
                <ArtDefs />
                <TileArt tileId={t.def.id} />
                {location.hash.includes('puntos') && t.def.segments.map((s, i) => (
                  <circle key={i} cx={l.anchors[i][0]} cy={l.anchors[i][1]} r="4" fill={DOT[s.type]} stroke="#fff" strokeWidth="1.2" />
                ))}
              </svg>
              <figcaption><b>{({ base: '', river: 'Río ', innsCathedrals: 'Posadas ', tradersBuilders: 'Comerciantes ' } as Record<string, string>)[t.def.expansion]}{t.def.letter}</b> ×{t.def.count}<br /><small>{t.def.name}</small></figcaption>
            </figure>
          );
        })}
      </div>
    </div>
  );
}
