import { useState } from 'preact/hooks';
import { disablePush, enablePush, pushSupport, testPush, updatePush, type PushPrefs } from '../data/push';
import { Btn, Card } from '../ui/components';
import { pushCreds, pushPrefs, pushPrio, toast } from '../state/store';

const OPTIONS: [keyof PushPrefs, string, string][] = [
  ['must', 'Imprescindible', 'El día antes a las 20:00 y 1 h antes'],
  ['rec', 'Recomendado', '1 h antes (Hora de incursiones, Horas destacadas buenas…)'],
  ['ending', 'Se acaba pronto', '24 h antes de que termine algo imprescindible'],
  ['codes', 'Códigos nuevos', 'Cuando aparece un código de regalo'],
  ['daily', 'Resumen diario', 'A las 9:00, qué hay hoy'],
];

const ERR: Record<string, string> = {
  permiso: 'No has dado permiso. Puedes activarlo en Ajustes del iPhone → Notificaciones → PoGo.',
  full: 'El servicio ya tiene el máximo de dispositivos.',
};

export function PushCard() {
  const [busy, setBusy] = useState(false);
  const sup = pushSupport();
  const creds = pushCreds.value, p = pushPrefs.value;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast(ERR[(e as Error).message] ?? 'No he podido conectar con el servicio de avisos.'); } finally { setBusy(false); }
  };
  const setPref = (k: keyof PushPrefs, v: boolean) => {
    const n = { ...p, [k]: v };
    pushPrefs.value = n;
    if (creds) void updatePush(creds, n).catch(() => toast('No he podido guardar el cambio en el servicio.'));
  };

  return (
    <Card>
      <h3>Notificaciones push</h3>
      {sup === 'off' ? <p class="meta" style={{ margin: 0 }}>El servicio de avisos aún no está conectado.</p>
        : sup === 'install' ? <p style={{ margin: 0 }}>En iPhone los avisos solo funcionan con la app <b>añadida a la pantalla de inicio</b>: en Safari, botón Compartir → «Añadir a pantalla de inicio». Después ábrela desde el icono y vuelve aquí.</p>
        : sup === 'unsupported' ? <p class="meta" style={{ margin: 0 }}>Este navegador no admite notificaciones push.</p>
        : sup === 'denied' ? <p style={{ margin: 0 }}>Las notificaciones están bloqueadas. Actívalas en Ajustes del iPhone → Notificaciones → PoGo.</p>
        : !creds ? (
          <>
            <p class="meta" style={{ margin: 0 }}>Te aviso de lo importante aunque no abras la app, con horas de silencio de {p.quietFrom}:00 a {p.quietTo}:00.</p>
            <div class="btns"><Btn kind="primary" icon="bell" disabled={busy} onClick={() => void run(async () => { pushCreds.value = await enablePush(p, pushPrio.value, null); toast('Avisos activados'); })}>Activar avisos</Btn></div>
          </>
        ) : (
          <>
            {OPTIONS.map(([k, t, d]) => (
              <label class="check" key={k}>
                <input type="checkbox" checked={!!p[k]} onChange={e => setPref(k, (e.currentTarget as HTMLInputElement).checked)} />
                <span class="grow"><b>{t}</b><br /><span class="meta">{d}</span></span>
              </label>
            ))}
            <p class="note" style={{ margin: 0 }}>Silencio de {p.quietFrom}:00 a {p.quietTo}:00. La prioridad de cada evento se actualiza sola cuando abres la app.</p>
            <div class="btns">
              <Btn icon="bell" disabled={busy} onClick={() => void run(async () => { await testPush(creds); toast('Enviada: debería llegarte en unos segundos'); })}>Enviar prueba</Btn>
              <Btn kind="text" disabled={busy} onClick={() => void run(async () => { await disablePush(creds); pushCreds.value = null; toast('Avisos desactivados'); })}>Desactivar</Btn>
            </div>
          </>
        )}
    </Card>
  );
}
