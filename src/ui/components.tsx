// Componentes del sistema de diseño (design-system/asistente-pogo/MASTER.md).
import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Ranked, SdMon } from '../engine/model';
import { copy } from '../state/store';
import { sprite } from '../data/sources';
import { Icon, type IconName } from './icons';

export function Card({ hot, class: cls = '', children }: { hot?: boolean; class?: string; children: ComponentChildren }) {
  return <article class={`card ${hot ? 'hot' : ''} ${cls}`}>{children}</article>;
}

export type TagKind = 'info' | 'primary' | 'shiny' | 'ok' | 'warn' | 'plain';
export const Tag = ({ kind = 'info', children }: { kind?: TagKind; children: ComponentChildren }) => <span class={`tag ${kind}`}>{children}</span>;

type BtnProps = { kind?: 'primary' | 'secondary' | 'text'; icon?: IconName; href?: string; children: ComponentChildren } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'icon' | 'type'>;
export function Btn({ kind = 'secondary', icon, href, children, ...rest }: BtnProps) {
  const inner = <>{icon && <Icon name={icon} size={18} />}{children}</>;
  if (href) return <a class={`btn ${kind}`} href={href} target="_blank" rel="noopener">{inner}</a>;
  return <button type="button" class={`btn ${kind}`} {...rest}>{inner}</button>;
}

export const CopyBtn = ({ text, label = 'Copiar', kind = 'primary' as const }: { text: string; label?: string; kind?: 'primary' | 'secondary' }) =>
  <Btn kind={kind} icon="copy" onClick={() => void copy(text)}>{label}</Btn>;

export function Img({ src, size, alt = '' }: { src?: string; size: number; alt?: string }) {
  const [ok, setOk] = useState(true);
  if (!src || !ok) return <span class="img-ph" style={{ width: size, height: size }} />;
  return <img src={src} width={size} height={size} alt={alt} loading="lazy" decoding="async" onError={() => setOk(false)} />;
}

export const MonChip = ({ m, onClick, on }: { m: SdMon; onClick?: () => void; on?: boolean }) => {
  const body = <><Img src={m.image} size={32} /><span>{m.name}</span>{m.canBeShiny && <Tag kind="shiny">shiny</Tag>}{on && <Icon name="check" size={16} />}</>;
  return onClick
    ? <button type="button" class={`mon ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>{body}</button>
    : <span class="mon">{body}</span>;
};

export function RankRow({ x, i, extra }: { x: Pick<Ranked, 'p' | 'label' | 'fast' | 'charged' | 'elite' | 'dps'>; i: number; extra?: string }) {
  return (
    <div class="rank">
      <span class="n">{i + 1}</span>
      <Img src={sprite(x.p.id)} size={40} />
      <div class="grow">
        <b>{x.label}</b>
        <div class="meta">{x.fast} / {x.charged}{x.elite ? ' · MT élite o evento' : ''}{extra ? ` · ${extra}` : ''}</div>
      </div>
      <span class="num">{x.dps.toFixed(1).replace('.', ',')}<small>DPS</small></span>
    </div>
  );
}

export const Bar = ({ pct }: { pct: number }) => (
  <div class="bar" role="progressbar" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100}>
    <i style={{ width: `${Math.max(0, Math.min(100, pct * 100))}%` }} />
  </div>
);

export const Empty = ({ icon = 'ball', children, action }: { icon?: IconName; children: ComponentChildren; action?: ComponentChildren }) => (
  <div class="empty"><Icon name={icon} size={28} /><p>{children}</p>{action}</div>
);

export const Banner = ({ children, action }: { children: ComponentChildren; action?: ComponentChildren }) => (
  <div class="banner" role="status"><Icon name="alert" size={22} /><span class="grow">{children}</span>{action}</div>
);

export const Skeleton = ({ lines = 3 }: { lines?: number }) => (
  <div class="card" aria-busy="true" aria-label="Cargando">
    <div class="sk" style={{ height: 20, width: '55%' }} />
    {Array.from({ length: lines }, (_, i) => <div class="sk" key={i} style={{ height: 14, width: `${90 - i * 12}%` }} />)}
  </div>
);

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div class="seg" role="radiogroup" aria-label={label}>
      {options.map(([k, l]) => <button type="button" role="radio" aria-checked={value === k} class={value === k ? 'on' : ''} key={k} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

export const Section = ({ title, sub, children, id }: { title: string; sub?: string; children: ComponentChildren; id?: string }) => (
  <section class="sec" id={id}>
    <h2>{title}</h2>
    {sub && <p class="sub">{sub}</p>}
    {children}
  </section>
);

export const Details = ({ summary, children, open }: { summary: string; children: ComponentChildren; open?: boolean }) => (
  <details class="details" open={open}><summary>{summary}</summary><div class="details-body">{children}</div></details>
);

export function NumField({ label, value, onChange, min = 0, max, step = 1, hint }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; hint?: string }) {
  return (
    <label class="field">
      <span>{label}</span>
      <input type="number" inputMode={step < 1 ? 'decimal' : 'numeric'} min={min} max={max} step={step} value={value}
        onChange={e => { const v = parseFloat((e.currentTarget as HTMLInputElement).value.replace(',', '.')); onChange(Number.isFinite(v) ? Math.max(min, max != null ? Math.min(max, v) : v) : min); }} />
      {hint && <small>{hint}</small>}
    </label>
  );
}
