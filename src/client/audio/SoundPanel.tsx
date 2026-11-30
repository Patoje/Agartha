import { useState } from 'react';
import { nextTrack, updateSettings, useSound } from './sound';
import { TRACKS } from './tracks';

/** Botón de sonido + panel de ajustes (música, efectos, volumen y créditos). */
export function SoundPanel({ floating = false }: { floating?: boolean }) {
  const { settings, nowPlaying } = useSound();
  const [open, setOpen] = useState(false);
  const [credits, setCredits] = useState(false);
  const icon = !settings.musicOn && !settings.sfxOn ? '🔇' : settings.musicOn ? '🎵' : '🔈';

  return (
    <div className={`sound ${floating ? 'floating' : ''}`}>
      <button className="sound-btn" title="Música y sonido" onClick={() => setOpen(!open)}>{icon}</button>
      {open && (
        <div className="sound-panel" onPointerDown={(e) => e.stopPropagation()}>
          <h3>Música y sonido</h3>
          <label className="srow">
            <input type="checkbox" checked={settings.musicOn} onChange={(e) => updateSettings({ musicOn: e.target.checked })} />
            <span>Música</span>
            <input type="range" min={0} max={1} step={0.05} value={settings.musicVolume} disabled={!settings.musicOn}
              onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })} />
          </label>
          <label className="srow">
            <input type="checkbox" checked={settings.sfxOn} onChange={(e) => updateSettings({ sfxOn: e.target.checked })} />
            <span>Efectos</span>
            <input type="range" min={0} max={1} step={0.05} value={settings.sfxVolume} disabled={!settings.sfxOn}
              onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })} />
          </label>
          {settings.musicOn && nowPlaying && (
            <div className="now">
              <span>♪ <b>{nowPlaying.title}</b><br /><small>{nowPlaying.author}</small></span>
              <button onClick={nextTrack} title="Siguiente tema">⏭</button>
            </div>
          )}
          <button className="link" onClick={() => setCredits(!credits)}>{credits ? 'Ocultar créditos' : 'Créditos de la música'}</button>
          {credits && (
            <ul className="credits">
              {TRACKS.map((t) => (
                <li key={t.file}>“{t.title}” — {t.author} <small>({t.license})</small></li>
              ))}
              <li><small>Descargados de chosic.com. Licencias: creativecommons.org/licenses/by/4.0 · by/3.0 · publicdomain/zero/1.0</small></li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
