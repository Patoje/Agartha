import { useEffect, useState } from 'react';
import {
  applyAction, canReturnAbbot, createGame, DEFAULT_OPTIONS, getTile, IllegalMove,
  type Action, type GameOptions, type GameState, type MeepleKind, type MeepleSpot,
} from '../engine';
import { PLAYER_COLORS, type PublicGame, type RoomState } from '../shared/protocol';
import { Board, TilePreview } from './Board';
import { Meeple } from './art/Meeple';
import { ExpansionMenu } from './ExpansionMenu';
import { HelpPanel, TileInfo } from './Info';
import { call, myToken, saveName, savedName, useRoom } from './net';
import { sfx } from './audio/sound';
import { SoundPanel } from './audio/SoundPanel';
import { useRef } from 'react';

const KIND_NAMES: Record<MeepleKind, string> = { normal: 'Seguidor', large: 'Grande', abbot: 'Abad', builder: 'Constructor', pig: 'Cerdo' };
const FEATURE_NAMES: Record<string, string> = {
  city: 'ciudad', road: 'camino', field: 'campo', monastery: 'monasterio', garden: 'jardín', abbot: 'abad retirado',
  wine: 'más vino', grain: 'más trigo', cloth: 'más tela',
};
const KIND_ENABLED = (k: MeepleKind, o: GameOptions) =>
  k === 'normal' || (k === 'large' ? o.largeMeeple : k === 'abbot' ? o.abbot : !!o.tradersBuilders);
const ALL_KINDS: MeepleKind[] = ['normal', 'large', 'abbot', 'builder', 'pig'];

/** Navegación simple por la URL: ?sala=CODIGO (online), ?local (misma compu), nada = inicio. */
function useRoute() {
  const read = () => {
    const q = new URLSearchParams(location.search);
    return { sala: q.get('sala')?.toUpperCase() ?? null, local: q.has('local') };
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const go = (search: string) => {
    history.pushState(null, '', search || location.pathname);
    setRoute(read());
  };
  return { ...route, go };
}

export function App() {
  const { sala, local, go } = useRoute();
  if (sala) return <OnlineRoom code={sala} onExit={() => go('?')} />;
  if (local) return <LocalGame onExit={() => go('?')} />;
  return <><SoundPanel floating /><Home onRoom={(c) => go(`?sala=${c}`)} onLocal={() => go('?local')} /></>;
}

// ───────────────────────────── Inicio ─────────────────────────────

function Home({ onRoom, onLocal }: { onRoom: (code: string) => void; onLocal: () => void }) {
  const [name, setName] = useState(savedName());
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!name.trim()) return setError('Poné tu nombre');
    saveName(name.trim());
    setBusy(true);
    const r = await call('room:create', { token: myToken(), name: name.trim() });
    setBusy(false);
    if (r.ok) onRoom(r.code as string);
    else setError(r.error);
  };
  const join = () => {
    if (!name.trim()) return setError('Poné tu nombre');
    const c = code.trim().toUpperCase().replace(/.*SALA=/, '');
    if (c.length < 4) return setError('Escribí el código de la sala');
    saveName(name.trim());
    onRoom(c);
  };

  return (
    <div className="setup">
      <h1>Agartha</h1>
      <p className="tagline">Construí el reino, una loseta a la vez</p>
      <section className="card">
        <h2>¿Cómo te llamás?</h2>
        <input className="big-input" value={name} maxLength={16} placeholder="Tu nombre" autoFocus
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
      </section>
      <div className="home-actions">
        <section className="card">
          <h2>Crear una sala</h2>
          <p>Se arma una sala y te da un link para pasarle a tus amigos.</p>
          <button className="primary big" disabled={busy} onClick={create}>Crear sala</button>
        </section>
        <section className="card">
          <h2>Unirme a una sala</h2>
          <p>Pegá el link o el código que te pasaron.</p>
          <div className="row">
            <input value={code} placeholder="Código, ej. KRTWB" onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && join()} />
            <button className="primary" onClick={join}>Entrar</button>
          </div>
        </section>
      </div>
      {error && <p className="error on-dark">{error}</p>}
      <button className="link on-dark" onClick={onLocal}>Jugar todos en esta computadora</button>
    </div>
  );
}

// ───────────────────────────── Sala online ─────────────────────────────

function OnlineRoom({ code, onExit }: { code: string; onExit: () => void }) {
  const [name, setName] = useState(savedName());
  const [ready, setReady] = useState(!!savedName());
  if (!ready) {
    return (
      <div className="setup">
        <h1>Agartha</h1>
        <section className="card">
          <h2>Te invitaron a la sala {code}</h2>
          <p>¿Cómo te llamás?</p>
          <div className="row">
            <input className="big-input" value={name} maxLength={16} autoFocus onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) { saveName(name.trim()); setReady(true); } }} />
            <button className="primary" disabled={!name.trim()} onClick={() => { saveName(name.trim()); setReady(true); }}>Entrar</button>
          </div>
        </section>
      </div>
    );
  }
  return <RoomScreen code={code} name={name} onExit={onExit} />;
}

function RoomScreen({ code, name, onExit }: { code: string; name: string; onExit: () => void }) {
  const { room, connected, error } = useRoom(code, name);

  const leave = () => { call('room:leave'); onExit(); };

  if (error && !room) {
    return (
      <div className="setup">
        <h1>Agartha</h1>
        <section className="card"><h2>No pudimos entrar</h2><p className="error">{error}</p>
          <button className="primary" onClick={onExit}>Volver al inicio</button></section>
      </div>
    );
  }
  if (!room) return <div className="setup"><h1>Agartha</h1><p className="tagline">Conectando…</p></div>;

  const banner = !connected && <div className="banner">Se cortó la conexión. Reconectando…</div>;

  if (!room.game) return <>{banner}<SoundPanel floating /><Lobby room={room} onLeave={leave} /></>;

  return (
    <>
      {banner}
      <GameView
        game={room.game}
        me={room.you}
        act={async (a) => { const r = await call('game:action', a); return r.ok ? null : r.error; }}
        onExit={leave}
        exitLabel="Salir de la sala"
        footer={room.game.phase === 'gameover' && room.seats[room.you ?? -1]?.isHost && (
          <button className="primary" onClick={() => call('room:restart')}>Volver a la sala para otra partida</button>
        )}
        offline={room.seats.map((s) => !s.connected)}
        roomCode={room.code}
        turnSeconds={room.turnSeconds}
        remainingMs={room.turnRemainingMs}
      />
    </>
  );
}

function Lobby({ room, onLeave }: { room: RoomState; onLeave: () => void }) {
  const me = room.you;
  const isHost = me !== null && room.seats[me]?.isHost;
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const link = `${location.origin}${location.pathname}?sala=${room.code}`;

  const run = async (p: Promise<{ ok: boolean; error?: string }>) => {
    const r = await p;
    setErr(r.ok ? null : (r as { error: string }).error);
  };

  return (
    <div className="setup">
      <h1>Agartha</h1>
      <section className="card share">
        <h2>Sala {room.code}</h2>
        <p>Pasale este link a tus amigos:</p>
        <div className="row">
          <input readOnly value={link} onFocus={(e) => e.target.select()} />
          <button className="primary" onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
            {copied ? '¡Copiado!' : 'Copiar link'}
          </button>
        </div>
      </section>

      <section className="card">
        <h2>Jugadores ({room.seats.length}/6)</h2>
        {room.seats.map((s, i) => (
          <div key={i} className="player-row">
            <span className={`dot ${s.connected ? 'on' : 'off'}`} title={s.connected ? 'Conectado' : 'Desconectado'} />
            <span className="seat-name">{s.name}{s.isHost && ' 👑'}{i === me && ' (vos)'}</span>
            {i === me ? (
              <div className="colors">
                {PLAYER_COLORS.map((c) => {
                  const taken = room.seats.some((q, j) => j !== i && q.color === c.value);
                  return <button key={c.value} title={c.name} disabled={taken} className={`color ${s.color === c.value ? 'sel' : ''}`}
                    style={{ background: c.value }} onClick={() => run(call('seat:update', { color: c.value }))} />;
                })}
              </div>
            ) : (
              <span className="swatch big" style={{ background: s.color }} />
            )}
            {isHost && i !== me && <button className="link" onClick={() => run(call('room:kick', { seat: i }))}>Echar</button>}
          </div>
        ))}
        {me === null && <p className="muted">La sala está llena o la partida ya empezó: mirás como espectador.</p>}
      </section>

      <section className="card">
        <h2>Modo de partida</h2>
        <div className="modes">
          <label className={`mode ${room.turnSeconds === 0 ? 'sel' : ''}`}>
            <input type="radio" disabled={!isHost} checked={room.turnSeconds === 0} onChange={() => run(call('room:turnSeconds', { seconds: 0 }))} />
            <span><b>Por turnos</b><small>Sin límite de tiempo: cada uno juega cuando puede.</small></span>
          </label>
          <label className={`mode ${room.turnSeconds > 0 ? 'sel' : ''}`}>
            <input type="radio" disabled={!isHost} checked={room.turnSeconds > 0} onChange={() => run(call('room:turnSeconds', { seconds: 60 }))} />
            <span><b>En vivo</b><small>Cada turno tiene un tiempo; si se acaba, la loseta se coloca sola y pasa al siguiente.</small></span>
          </label>
        </div>
        {room.turnSeconds > 0 && (
          <div className="row seconds">
            <span>Tiempo por turno:</span>
            {[30, 45, 60, 90, 120, 180, 300].map((sec) => (
              <button key={sec} disabled={!isHost} className={room.turnSeconds === sec ? 'sel' : ''}
                onClick={() => run(call('room:turnSeconds', { seconds: sec }))}>{sec < 60 ? `${sec}s` : `${sec / 60}m`}</button>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Expansiones {!isHost && <small className="muted">(elige quien creó la sala)</small>}</h2>
        <ExpansionMenu options={room.options} readOnly={!isHost} onChange={(o) => run(call('room:options', o))} />
      </section>

      {err && <p className="error on-dark">{err}</p>}
      {isHost ? (
        <button className="primary big" disabled={room.seats.length < 2} onClick={() => run(call('room:start'))}>
          {room.seats.length < 2 ? 'Esperando jugadores…' : 'Empezar partida'}
        </button>
      ) : (
        <p className="tagline">Esperando que {room.seats.find((s) => s.isHost)?.name ?? 'el anfitrión'} empiece la partida…</p>
      )}
      <button className="link on-dark" onClick={onLeave}>Salir de la sala</button>
    </div>
  );
}

// ───────────────────────────── Partida local ─────────────────────────────

const LOCAL_KEY = 'agartha.local';

function LocalGame({ onExit }: { onExit: () => void }) {
  const [game, setGame] = useState<GameState | null>(() => {
    try { const s = localStorage.getItem(LOCAL_KEY); return s ? JSON.parse(s) : null; } catch { return null; }
  });
  useEffect(() => { if (game) localStorage.setItem(LOCAL_KEY, JSON.stringify(game)); }, [game]);

  if (!game) return <><SoundPanel floating /><LocalSetup onStart={setGame} onExit={onExit} /></>;
  const view: PublicGame = { ...game, deckCount: game.deck.length };
  return (
    <GameView
      game={view}
      me={game.phase === 'gameover' ? null : game.current}
      act={async (a) => {
        try { setGame(applyAction(game, game.current, a)); return null; } catch (e) {
          if (e instanceof IllegalMove) return e.message;
          throw e;
        }
      }}
      onExit={() => { localStorage.removeItem(LOCAL_KEY); setGame(null); }}
      exitLabel="Abandonar partida"
      footer={game.phase === 'gameover' && <button className="primary" onClick={() => { localStorage.removeItem(LOCAL_KEY); setGame(null); }}>Nueva partida</button>}
      onHome={onExit}
    />
  );
}

function LocalSetup({ onStart, onExit }: { onStart: (g: GameState) => void; onExit: () => void }) {
  const [players, setPlayers] = useState([
    { name: 'Jugador 1', color: PLAYER_COLORS[0].value },
    { name: 'Jugador 2', color: PLAYER_COLORS[1].value },
  ]);
  const [opts, setOpts] = useState<GameOptions>(DEFAULT_OPTIONS);
  return (
    <div className="setup">
      <h1>Agartha</h1>
      <p className="tagline">Partida en esta computadora</p>
      <section className="card">
        <h2>Jugadores</h2>
        {players.map((p, i) => (
          <div key={i} className="player-row">
            <input value={p.name} maxLength={16} onChange={(e) => setPlayers(players.map((q, j) => (j === i ? { ...q, name: e.target.value } : q)))} />
            <div className="colors">
              {PLAYER_COLORS.map((c) => (
                <button key={c.value} title={c.name} disabled={players.some((q, j) => j !== i && q.color === c.value)}
                  className={`color ${p.color === c.value ? 'sel' : ''}`} style={{ background: c.value }}
                  onClick={() => setPlayers(players.map((q, j) => (j === i ? { ...q, color: c.value } : q)))} />
              ))}
            </div>
            {players.length > 2 && <button className="link" onClick={() => setPlayers(players.filter((_, j) => j !== i))}>Quitar</button>}
          </div>
        ))}
        {players.length < 6 && (
          <button className="secondary" onClick={() => {
            const free = PLAYER_COLORS.find((c) => !players.some((p) => p.color === c.value))!;
            setPlayers([...players, { name: `Jugador ${players.length + 1}`, color: free.value }]);
          }}>+ Agregar jugador</button>
        )}
      </section>
      <section className="card"><h2>Expansiones</h2><ExpansionMenu options={opts} onChange={setOpts} /></section>
      <button className="primary big" onClick={() => onStart(createGame(players, opts, Date.now()))}>Empezar partida</button>
      <button className="link on-dark" onClick={onExit}>Volver al inicio</button>
    </div>
  );
}

// ───────────────────────────── Vista de partida ─────────────────────────────

function GameView({ game, me, act, onExit, exitLabel, footer, offline, roomCode, onHome, turnSeconds = 0, remainingMs = null }: {
  game: PublicGame;
  me: number | null;
  act: (a: Action) => Promise<string | null>;
  onExit: () => void;
  exitLabel: string;
  footer?: React.ReactNode;
  offline?: boolean[];
  roomCode?: string;
  onHome?: () => void;
  turnSeconds?: number;
  remainingMs?: number | null;
}) {
  const [rot, setRot] = useState(0);
  const [kind, setKind] = useState<MeepleKind>('normal');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const current = game.current;
  const player = game.players[current];
  const myTurn = me !== null && me === current && game.phase !== 'gameover';
  const g = game as unknown as GameState; // las funciones del motor no necesitan el mazo

  // Reloj del modo en vivo: el servidor manda cuánto queda; acá se descuenta localmente.
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { setDeadline(remainingMs === null ? null : Date.now() + remainingMs); }, [remainingMs, game.turn]);
  useEffect(() => {
    if (deadline === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  const left = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));

  // ── Sonidos según lo que pasa en la partida ──
  const prev = useRef({ tiles: Object.keys(game.board).length, meeples: game.meeples.length, scores: game.scores.length,
    timeouts: game.timeouts?.length ?? 0, myTurn, over: game.phase === 'gameover', left });
  useEffect(() => {
    const p = prev.current;
    const tiles = Object.keys(game.board).length;
    const over = game.phase === 'gameover';
    if (tiles > p.tiles) sfx.place();
    if (game.meeples.length > p.meeples) setTimeout(sfx.meeple, 120);
    if (game.scores.length > p.scores) setTimeout(sfx.score, 250);
    if ((game.timeouts?.length ?? 0) > p.timeouts) sfx.timeout();
    if (myTurn && !p.myTurn && roomCode) setTimeout(sfx.yourTurn, 350);
    if (over && !p.over) setTimeout(sfx.fanfare, 500);
    prev.current = { ...p, tiles, meeples: game.meeples.length, scores: game.scores.length, timeouts: game.timeouts?.length ?? 0, myTurn, over };
  }, [game, myTurn, roomCode]);
  // Tic-tac en los últimos 10 segundos (solo para quien le toca)
  useEffect(() => {
    if (left !== null && left <= 10 && left > 0 && left !== prev.current.left && (myTurn || !roomCode)) sfx.tick(left);
    prev.current.left = left;
  }, [left, myTurn, roomCode]);

  const send = async (a: Action) => {
    if (busy) return;
    setBusy(true);
    const err = await act(a);
    setBusy(false);
    setError(err);
    if (err) sfx.error();
  };

  useEffect(() => { setKind('normal'); setRot(0); }, [game.turn]);
  useEffect(() => { if (me !== null && game.players[me].supply[kind] <= 0) setKind('normal'); }, [game, kind, me]);

  // Aviso cuando es tu turno (título de la pestaña)
  useEffect(() => {
    document.title = myTurn ? '¡Tu turno! · Agartha' : 'Agartha';
  }, [myTurn]);

  const onMeeple = (spot: MeepleSpot) => {
    const k = spot.kinds.includes(kind) ? kind : spot.kinds[0];
    send({ type: 'meeple', seg: spot.seg, kind: k });
  };

  const lastEvents = game.scores.slice(-10).reverse();
  const ranking = game.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.score - a.score);
  const mine = me !== null ? game.players[me] : null;

  return (
    <div className="play">
      <Board game={g} rot={rot} setRot={setRot} canAct={myTurn && !busy} onInspect={(t) => setInfo(t)}
        onPlace={(x, y, r) => { setRot(r); send({ type: 'place', x, y, rot: r }); }} onMeeple={onMeeple} selectedKind={kind} />

      {help && <HelpPanel options={game.options} onClose={() => setHelp(false)} />}
      <aside className={`side ${sheetOpen ? 'open' : ''} ${myTurn && game.phase === 'meeple' ? 'meeple-phase' : ''}`}>
        <button className="sheet-handle" onClick={() => setSheetOpen(!sheetOpen)} aria-label="Mostrar u ocultar panel">
          <span className="grip" />
          {game.players.map((p, i) => (
            <b key={i} className={`mini-score ${i === current ? 'now' : ''}`}><i style={{ background: p.color }} />{p.score}</b>
          ))}
          <em>{sheetOpen ? '▼' : '▲'}</em>
        </button>
        <header>
          <h1>Agartha</h1>
          {roomCode && <span className="code" title="Código de la sala">Sala {roomCode}</span>}
          <button className="info-btn help-btn" title="Cómo se juega y cómo se suma" onClick={() => setHelp(true)}>?</button>
          <SoundPanel />
          <span className="deck" title="Losetas en el mazo">🂠 {game.deckCount}</span>
        </header>

        <ul className="players">
          {game.players.map((p, i) => (
            <li key={i} className={`${i === current && game.phase !== 'gameover' ? 'active' : ''} ${offline?.[i] ? 'offline' : ''}`}>
              <span className="swatch" style={{ background: p.color }} />
              <span className="pname">{p.name}{i === me && roomCode ? ' (vos)' : ''}{offline?.[i] ? ' ⚠' : ''}</span>
              <span className="supply" title="Seguidores disponibles">
                <MiniMeeple color={p.color} kind="normal" /> {p.supply.normal}
                {game.options.largeMeeple && <> <MiniMeeple color={p.color} kind="large" /> {p.supply.large}</>}
                {game.options.abbot && <> <MiniMeeple color={p.color} kind="abbot" /> {p.supply.abbot}</>}
                {game.options.tradersBuilders && p.goods && (
                  <span className="goods" title="Mercancías: vino · trigo · tela"> 🍷{p.goods.wine} 🌾{p.goods.grain} 🧵{p.goods.cloth}</span>
                )}
              </span>
              <span className="score">{p.score}</span>
            </li>
          ))}
        </ul>

        {game.phase === 'gameover' ? (
          <section className="turn gameover">
            <h2>¡Fin de la partida!</h2>
            <ol>{ranking.map((p) => <li key={p.i}><span className="swatch" style={{ background: p.color }} /> {p.name} — <b>{p.score}</b></li>)}</ol>
            {footer}
          </section>
        ) : (
          <section className={`turn ${myTurn ? 'mine' : ''}`}>
            {left !== null && turnSeconds > 0 && (
              <div className={`timer ${left <= 10 ? 'hurry' : ''} ${left <= 5 ? 'panic' : ''}`}>
                <div className="bar" style={{ width: `${Math.min(100, (left / turnSeconds) * 100)}%` }} />
                <span>⏳ {left}s</span>
              </div>
            )}
            <h2><span className="swatch" style={{ background: player.color }} />
              {myTurn ? (roomCode ? '¡Te toca!' : `Turno de ${player.name}`) : `Juega ${player.name}`}</h2>
            {game.phase === 'place' && game.drawn && (
              <>
                <div className="preview">
                  <TilePreview tileId={game.drawn} rot={rot} />
                  {myTurn && (
                    <div className="rotate">
                      <button onClick={() => setRot((rot + 3) % 4)} title="Rotar a la izquierda (E)">⟲</button>
                      <button onClick={() => setRot((rot + 1) % 4)} title="Rotar a la derecha (R)">⟳</button>
                    </div>
                  )}
                </div>
                <p className="tilename">{getTile(game.drawn).def.name}
                  <button className="info-btn" title="¿Qué es cada cosa de esta loseta?" onClick={() => setInfo(info ? null : game.drawn)}>ℹ</button></p>
                {info && <TileInfo tileId={info} options={game.options} onClose={() => setInfo(null)} />}
                {myTurn && <p className="hint">Elegí un casillero marcado. Rotá con <kbd>R</kbd>, <kbd>E</kbd> o clic derecho.</p>}
              </>
            )}
            {game.phase === 'meeple' && myTurn && mine && (
              <>
                <p>¿Querés poner un seguidor? Tocá un círculo sobre la loseta.</p>
                <div className="kinds">
                  {ALL_KINDS.filter((k) => KIND_ENABLED(k, game.options)).map((k) => (
                    <button key={k} className={`kind ${kind === k ? 'sel' : ''}`} disabled={mine.supply[k] <= 0} onClick={() => setKind(k)}>
                      <MiniMeeple color={mine.color} kind={k} size={26} /> {KIND_NAMES[k]} ({mine.supply[k]})
                    </button>
                  ))}
                </div>
                <div className="actions">
                  <button className="secondary" disabled={busy} onClick={() => send({ type: 'skip' })}>No poner seguidor</button>
                  {canReturnAbbot(g) && (
                    <button className="secondary" disabled={busy} onClick={() => send({ type: 'returnAbbot' })}>Retirar abad (cobra ya)</button>
                  )}
                </div>
              </>
            )}
            {game.phase === 'meeple' && !myTurn && <p className="muted">{player.name} está decidiendo dónde poner un seguidor…</p>}
            {error && <p className="error">{error}</p>}
            {(() => {
              const t = game.timeouts?.[game.timeouts.length - 1];
              return t && t.turn === game.turn - 1 ? (
                <p className="muted">⏳ {game.players[t.player].name} se quedó sin tiempo: la loseta se colocó sola.</p>
              ) : null;
            })()}
          </section>
        )}

        <section className="log">
          <h3>Últimas puntuaciones</h3>
          {lastEvents.length === 0 && <p className="muted">Todavía nadie sumó puntos.</p>}
          <ul>
            {lastEvents.map((e, i) => (
              <li key={i}>
                <span className="swatch" style={{ background: game.players[e.player].color }} />
                {game.players[e.player].name} +{e.points} por {FEATURE_NAMES[e.feature]}{e.final ? ' (final)' : ''}
              </li>
            ))}
          </ul>
        </section>

        <footer>
          <button className="link" onClick={() => { if (confirm(`¿${exitLabel}?`)) onExit(); }}>{exitLabel}</button>
          {onHome && <button className="link" onClick={onHome}>Inicio</button>}
        </footer>
      </aside>
    </div>
  );
}

function MiniMeeple({ color, kind, size = 16 }: { color: string; kind: MeepleKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-4 -6 28 30" style={{ verticalAlign: 'middle' }}>
      <Meeple x={10} y={11} color={color} kind={kind === 'large' ? 'normal' : kind} size={0.85} />
      {kind === 'large' && <text x="17" y="22" fontSize="11" fontWeight="bold" fill="#222">+</text>}
    </svg>
  );
}
