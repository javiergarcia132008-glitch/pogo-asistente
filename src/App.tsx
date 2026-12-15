import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { ago } from './engine/dates';
import { Banner, Btn, Empty, Skeleton } from './ui/components';
import { Icon, type IconName } from './ui/icons';
import { live, liveState, ready, refresh, theme, toastMsg } from './state/store';
import { Hoy } from './views/Hoy';
import { Eventos } from './views/Eventos';
import { Incursiones } from './views/Incursiones';
import { Cuenta } from './views/Cuenta';
import { Gasto } from './views/Gasto';
import { Ajustes } from './views/Ajustes';

const VIEWS = {
  hoy: { title: 'Hoy', icon: 'home', C: Hoy },
  eventos: { title: 'Eventos', icon: 'calendar', C: Eventos },
  raids: { title: 'Incursiones', icon: 'raid', C: Incursiones },
  cuenta: { title: 'Mi cuenta', icon: 'ball', C: Cuenta },
  gasto: { title: 'Gasto', icon: 'euro', C: Gasto },
  ajustes: { title: 'Ajustes', icon: 'sliders', C: Ajustes },
} as const satisfies Record<string, { title: string; icon: IconName; C: () => unknown }>;
type View = keyof typeof VIEWS;
const TABS: View[] = ['hoy', 'eventos', 'raids', 'cuenta', 'gasto'];

const readHash = (): View => { const v = location.hash.slice(1); return v in VIEWS ? (v as View) : 'hoy'; };
const view = signal<View>(readHash());
const busy = signal(false);
window.addEventListener('hashchange', () => { view.value = readHash(); window.scrollTo(0, 0); });

const fmtToday = () => {
  const s = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  return s[0].toUpperCase() + s.slice(1);
};

export function App() {
  const v = VIEWS[view.value];
  const l = live.value, st = liveState.value;
  useEffect(() => {
    const root = document.documentElement;
    if (theme.value === 'auto') root.removeAttribute('data-theme'); else root.dataset.theme = theme.value;
  }, [theme.value]);
  useEffect(() => { document.title = `${v.title} · Asistente PoGo`; }, [v]);
  const doRefresh = async () => { busy.value = true; await refresh(true); busy.value = false; };
  return (
    <>
      <header class="top">
        <div class="top-row">
          <div class="grow">
            <h1>{v.title}</h1>
            <p>{view.value === 'hoy' ? `${fmtToday()} · ` : ''}{l ? `datos ${ago(l.t)}` : st === 'loading' ? 'Cargando datos…' : 'Sin datos'}</p>
          </div>
          <button type="button" class={`iconbtn ${busy.value ? 'spin' : ''}`} aria-label="Actualizar datos" onClick={() => void doRefresh()} disabled={busy.value}><Icon name="refresh" /></button>
          <a class="iconbtn" href="#ajustes" aria-label="Ajustes"><Icon name="sliders" /></a>
        </div>
      </header>
      <main>
        {st === 'offline' && <Banner action={<Btn kind="text" onClick={() => void doRefresh()}>Reintentar</Btn>}>Sin conexión: datos de {l ? ago(l.t).replace('hace ', 'hace ') : 'antes'}.</Banner>}
        {!ready.value ? <section class="sec"><Skeleton /><Skeleton lines={2} /></section> : st === 'error' && !l ? (
          <section class="sec"><Empty icon="alert" action={<Btn kind="primary" icon="refresh" onClick={() => void doRefresh()}>Reintentar</Btn>}>No he podido descargar los eventos. Revisa la conexión.</Empty></section>
        ) : <v.C />}
      </main>
      <nav class="tabs" aria-label="Secciones">
        {TABS.map(k => (
          <a href={`#${k}`} class={view.value === k ? 'on' : ''} aria-current={view.value === k ? 'page' : undefined} key={k}>
            <Icon name={VIEWS[k].icon} />{VIEWS[k].title}
          </a>
        ))}
      </nav>
      {toastMsg.value && <div class="toast" role="status">{toastMsg.value}</div>}
    </>
  );
}
