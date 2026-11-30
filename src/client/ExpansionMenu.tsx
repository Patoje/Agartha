import type { GameOptions } from '../engine';

interface Item {
  key?: keyof GameOptions;
  name: string;
  desc: string;
}

/** Catálogo de expansiones. Las que tienen `key` ya están implementadas. */
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'Juego base',
    items: [
      { key: 'farmers', name: 'Granjeros', desc: 'Seguidores acostados en los campos: 3 pts por ciudad completa al final.' },
      { key: 'river', name: 'El Río', desc: 'Se arranca por el nacimiento y se arma el río antes que el resto.' },
      { key: 'abbot', name: 'El Abad', desc: 'Va en monasterios o jardines; se retira cobrando lo que vale.' },
      { key: 'largeMeeple', name: 'Seguidor grande', desc: 'Uno por jugador: cuenta como dos para la mayoría.' },
    ],
  },
  {
    title: 'De la Big Box',
    items: [
      { key: 'innsCathedrals', name: 'Posadas y Catedrales', desc: '18 losetas. Posada: el camino vale 2 por loseta (0 si queda sin cerrar). Catedral: la ciudad vale 3 por loseta (0 si queda sin cerrar).' },
      { key: 'tradersBuilders', name: 'Comerciantes y Constructores', desc: '24 losetas. Vino, trigo y tela para quien cierra la ciudad (+10 al que más junta). Constructor: turno doble. Cerdo: +1 por ciudad al granjero.' },
      { name: 'Mini: Máquinas Voladoras', desc: 'Próximamente: el seguidor vuela según un dado.' },
      { name: 'Mini: Los Mensajes', desc: 'Próximamente: mensajes con premios en el marcador.' },
      { name: 'Mini: Los Transbordadores', desc: 'Próximamente: balsas en los lagos que conectan caminos.' },
      { name: 'Mini: Las Minas de Oro', desc: 'Próximamente: lingotes de oro que se reparten al completar.' },
      { name: 'Mini: Mago y Bruja', desc: 'Próximamente: el mago suma, la bruja divide.' },
      { name: 'Mini: Los Ladrones', desc: 'Próximamente: roban parte de los puntos de otro.' },
      { name: 'Mini: Círculos en el Trigo', desc: 'Próximamente: todos agregan o retiran un seguidor.' },
    ],
  },
  {
    title: 'Próximamente',
    items: [
      { name: 'La Princesa y el Dragón', desc: 'Dragón que se come seguidores, hada, portales y princesa.' },
      { name: 'La Torre', desc: 'Torres que capturan seguidores.' },
      { name: 'Abadía y Alcalde', desc: 'Abadías, alcalde, carreta y granero.' },
      { name: 'Conde, Rey y Ladrón', desc: 'Rey, barón ladrón, Ciudad del Conde y Río II.' },
      { name: 'La Catapulta', desc: 'Minijuego de puntería.' },
      { name: 'Puentes, Castillos y Bazares', desc: 'Puentes, castillos y subastas.' },
      { name: 'Colinas y Ovejas', desc: 'Pastor, ovejas y lobos, colinas y viñedos.' },
      { name: 'El Circo', desc: 'Carpa, acróbatas y maestro de pista.' },
    ],
  },
];

export function ExpansionMenu({ options, onChange, readOnly = false }: {
  options: GameOptions; onChange?: (o: GameOptions) => void; readOnly?: boolean;
}) {
  return (
    <div className="expansions">
      {GROUPS.map((g) => (
        <div key={g.title} className="exp-group">
          <h3>{g.title}</h3>
          {g.items.map((it) => (
            <label key={it.name} className={`toggle ${it.key ? '' : 'disabled'}`}>
              <input type="checkbox" disabled={!it.key || readOnly} checked={it.key ? !!options[it.key] : false}
                onChange={(e) => it.key && onChange?.({ ...options, [it.key]: e.target.checked })} />
              <span><b>{it.name}</b><small>{it.desc}</small></span>
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}
