import { ago } from '../engine/dates';
import { GOCAL } from '../data/sources';
import { wipeAll } from '../data/storage';
import { Btn, Card, Section, Seg } from '../ui/components';
import { live, liveState, promos, refresh, theme, toast } from '../state/store';
import { ICS_FEEDS, downloadICS } from './shared';

export function Ajustes() {
  const l = live.value;
  return (
    <>
      <Section title="Aspecto">
        <Seg label="Tema" value={theme.value} onChange={v => { theme.value = v; }} options={[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']]} />
      </Section>
      <Section title="Avisos">
        <div class="stack">
          <Card>
            <h3>Notificaciones push</h3>
            <p class="meta" style={{ margin: 0 }}>Próximamente: avisos en el iPhone el día antes y 1 h antes de lo imprescindible. Necesitan que añadas la app a la pantalla de inicio.</p>
          </Card>
          <Card>
            <h3>Mi calendario de lo importante</h3>
            <p class="meta" style={{ margin: 0 }}>Descarga los eventos imprescindibles y recomendados con aviso el día antes y 30 min antes. Ábrelo en el iPhone para añadirlo a Calendario.</p>
            <div class="btns"><Btn kind="primary" icon="download" onClick={() => toast(`${downloadICS()} eventos con aviso`)}>Descargar .ics</Btn></div>
          </Card>
          <Card>
            <h3>Calendarios suscritos</h3>
            <table>
              <thead><tr><th>Calendario</th><th>iPhone</th><th>Google</th></tr></thead>
              <tbody>{ICS_FEEDS.map(([f, n]) => (
                <tr key={f}><td>{n}</td><td><a href={`webcal://${GOCAL}${f}`}>Suscribir</a></td>
                  <td><a href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent('webcal://' + GOCAL + f)}`} target="_blank" rel="noopener">Suscribir</a></td></tr>
              ))}</tbody>
            </table>
            <p class="note">De GO Calendar (proyecto abierto que lee Leek Duck), con la hora local correcta.</p>
          </Card>
        </div>
      </Section>
      <Section title="Datos">
        <Card>
          <p style={{ margin: 0 }}>Eventos: {l ? ago(l.t) : 'sin datos'}{liveState.value === 'offline' ? ' (sin conexión)' : ''}. Se actualizan solos cada 3 horas para no sobrecargar a ScrapedDuck.</p>
          <p class="meta" style={{ margin: 0 }}>Promociones revisadas: {promos.value?.updated ?? '—'}.</p>
          <div class="btns">
            <Btn icon="refresh" onClick={() => void refresh(true).then(() => toast('Datos al día'))}>Actualizar ahora</Btn>
            <Btn kind="text" icon="trash" onClick={() => { if (confirm('¿Borrar todos tus datos de esta app (colección, nivel, gastos y ajustes)?')) void wipeAll().then(() => location.reload()); }}>Borrar mis datos</Btn>
          </div>
        </Card>
      </Section>
      <Section title="Privacidad y fuentes">
        <Card>
          <ul class="tips">
            <li>La app nunca se conecta a Pokémon GO ni te pide la cuenta: solo usa datos públicos y lo que tú apuntas.</li>
            <li>Tus datos se quedan en este iPhone.</li>
            <li>Eventos e incursiones: <a href="https://leekduck.com" target="_blank" rel="noopener">Leek Duck</a> vía <a href="https://github.com/bigfoott/ScrapedDuck" target="_blank" rel="noopener">ScrapedDuck</a>. Estadísticas: <a href="https://github.com/mgrann03/pokemon-resources" target="_blank" rel="noopener">pokemon-resources</a> (DialgaDex). Sprites: PokeAPI. Calendarios: GO Calendar.</li>
            <li>Proyecto no oficial, sin relación con Niantic, Scopely, Nintendo ni The Pokémon Company.</li>
          </ul>
        </Card>
      </Section>
    </>
  );
}
