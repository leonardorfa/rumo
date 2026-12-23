"use client";

import { Icone } from "./Icones";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { brl, brlSigned, monthName, shiftMonth } from "@/lib/format";
import { animOn, useAnim } from "@/lib/anim";
import { desfazerPara, getData, update } from "@/lib/store";
import type { Data } from "@/lib/types";

// ---------- esconder valores (olho, estilo Nubank) ----------
export const HideCtx = createContext(false);

/** Número que sobe até o valor (só nos destaques, com `count`). */
function useCountUp(v: number, on: boolean) {
  const anim = useAnim();
  const ativo = on && anim;
  const de = useRef(ativo ? 0 : v);
  const [x, setX] = useState(ativo ? 0 : v);
  useEffect(() => {
    if (!ativo) { de.current = v; setX(v); return; }
    // Temporizador (e não requestAnimationFrame): o navegador pausa o rAF com a tela apagada ou o app em
    // segundo plano, e o número ficaria parado no zero. Aqui sempre termina no valor certo.
    const a = de.current, b = v, t0 = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / 900);
      const val = k >= 1 ? b : a + (b - a) * (1 - (1 - k) ** 3);
      de.current = val;
      setX(val);
      if (k >= 1) clearInterval(id);
    }, 24);
    return () => clearInterval(id);
  }, [v, ativo]);
  return ativo ? x : v;
}

export function Money({ v, signed, className = "", count }: { v: number; signed?: boolean; className?: string; count?: boolean }) {
  const hidden = useContext(HideCtx);
  const shown = useCountUp(v, !!count && !hidden);
  return <span className={`num ${className}`}>{hidden ? "R$ ••••" : signed ? brlSigned(shown) : brl(shown)}</span>;
}

/** Cartão que se inclina para onde você toca (3D leve). */
export function Tilt({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const anim = useAnim();
  const mexe = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!anim || !el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(900px) rotateX(${(-y * 8).toFixed(2)}deg) rotateY(${(x * 10).toFixed(2)}deg) scale(1.01)`;
    el.style.setProperty("--brilho", `${((x + 0.5) * 100).toFixed(0)}%`);
  };
  const solta = () => { if (ref.current) ref.current.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg) scale(1)"; };
  return <div ref={ref} className={`tilt ${className}`} onPointerMove={mexe} onPointerLeave={solta} onPointerUp={solta} onPointerCancel={solta}>{children}</div>;
}

// ---------- blocos ----------
export function Card({ children, className = "", onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`card block w-full text-left p-4 ${className}`}>
      {children}
    </Tag>
  );
}

export function Title({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between pt-3 pb-3">
      <h1 className="text-[28px] leading-tight font-bold tracking-tight">{children}</h1>
      {right}
    </div>
  );
}

export function Section({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between mt-6 mb-2 px-1">
      <h2 className="text-[17px] font-semibold">{children}</h2>
      {action}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-1 min-[360px]:gap-1.5 text-[12px] min-[360px]:text-[13px] font-medium overflow-x-auto sem-barra" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={`seg grow shrink-0 px-1.5 min-[360px]:px-2.5 whitespace-nowrap h-9 rounded-full transition-colors ${o.value === value ? "seg-on font-semibold" : ""}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Barra de progresso; passou de 100% vira alerta. */
export function Progress({ value, max, color = "var(--meu)" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const over = max > 0 && value > max;
  const anim = useAnim();
  const [w, setW] = useState(anim ? 0 : pct); // entra crescendo
  useEffect(() => {
    if (!anim) { setW(pct); return; }
    const t = setTimeout(() => setW(pct), 40);
    return () => clearTimeout(t);
  }, [pct, anim]);
  return (
    <div className="h-2 rounded-full bg-fill overflow-hidden" role="progressbar" aria-valuenow={Math.round(pct)}>
      <div className="h-full rounded-full" style={{ width: `${w}%`, background: over ? "var(--alert)" : `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 55%, var(--s1)))`, transition: anim ? "width .9s cubic-bezier(.2,.8,.2,1)" : undefined }} />
    </div>
  );
}

export function MonthSwitcher({ month, onChange, max }: { month: string; onChange: (m: string) => void; max?: string }) {
  const atMax = !!max && month >= max;
  return (
    <div className="flex items-center gap-1">
      <button aria-label="Mês anterior" className="w-9 h-9 rounded-full text-link text-xl" onClick={() => onChange(shiftMonth(month, -1))}>‹</button>
      <span className="min-w-[96px] text-center font-semibold">{monthName(month)}</span>
      <button aria-label="Próximo mês" disabled={atMax} className="w-9 h-9 rounded-full text-link text-xl disabled:opacity-25" onClick={() => onChange(shiftMonth(month, 1))}>›</button>
    </div>
  );
}

export function Button({ children, onClick, tone = "fill", className = "", disabled }: {
  children: React.ReactNode; onClick?: () => void; tone?: "fill" | "primary" | "danger"; className?: string; disabled?: boolean;
}) {
  const t = tone === "primary" ? "btn-primary" : tone === "danger" ? "bg-fill text-alert btn-soft" : "bg-fill text-link btn-soft";
  return (
    <button disabled={disabled} onClick={onClick} className={`h-11 px-4 rounded-xl font-semibold disabled:opacity-40 ${t} ${className}`}>
      {children}
    </button>
  );
}

// ---------- folha que sobe de baixo ----------
// Com uma janela aberta, a página de trás não pode rolar (no iPhone ela rolava junto e a janela ficava torta).
let travas = 0;
let rolagemSalva = 0;
function travarRolagem() {
  if (travas++ > 0) return;
  rolagemSalva = window.scrollY;
  const b = document.body.style;
  b.position = "fixed"; b.top = `-${rolagemSalva}px`; b.left = "0"; b.right = "0"; b.width = "100%";
}
function soltarRolagem() {
  if (--travas > 0) return;
  travas = 0;
  const b = document.body.style;
  b.position = ""; b.top = ""; b.left = ""; b.right = ""; b.width = "";
  window.scrollTo(0, rolagemSalva);
}

export function Sheet({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode;
}) {
  // Saída animada: com `open` virando falso a janela fica um instante a mais, encolhendo.
  // Quando quem usa tira a janela da tela de uma vez (`{x && <Sheet/>}`), a saída vem de uma cópia
  // que fica por cima só enquanto encolhe.
  const raiz = useRef<HTMLDivElement | null>(null);
  const [mostrando, setMostrando] = useState(open);
  const [saindo, setSaindo] = useState(false);
  useEffect(() => {
    if (open) { setMostrando(true); setSaindo(false); return; }
    if (!mostrando) return;
    if (!animOn()) { setMostrando(false); return; }
    setSaindo(true);
    const t = setTimeout(() => { setMostrando(false); setSaindo(false); }, 240);
    return () => clearTimeout(t);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // iOS pausa os temporizadores quando o seletor de arquivos ou outro app abre: ao voltar, fecha de vez o que já devia ter fechado
  useEffect(() => {
    const volta = () => {
      if (document.visibilityState === "hidden" || open) return;
      setMostrando(false); setSaindo(false);
      document.querySelectorAll(".sheet-ghost").forEach((e) => e.remove());
    };
    document.addEventListener("visibilitychange", volta);
    window.addEventListener("pageshow", volta);
    return () => { document.removeEventListener("visibilitychange", volta); window.removeEventListener("pageshow", volta); };
  }, [open]);
  useLayoutEffect(() => () => {
    const el = raiz.current;
    if (!el || !animOn()) return;
    const copia = el.cloneNode(true) as HTMLElement;
    copia.classList.add("sheet-ghost");
    copia.style.pointerEvents = "none";
    copia.removeAttribute("role");
    document.body.appendChild(copia);
    copia.addEventListener("animationend", () => copia.remove(), true);
    setTimeout(() => copia.remove(), 300);
  }, []);
  // O teclado do iPhone não encolhe a página: a folha ficava por trás dele e escondia o campo.
  // Acompanha a área realmente visível (visualViewport) e leva o campo focado para o meio.
  const [vv, setVv] = useState<{ h: number; top: number; baixo: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const v = window.visualViewport;
    const sync = () => v && setVv({ h: v.height, top: v.offsetTop, baixo: Math.max(0, Math.round(window.innerHeight - v.offsetTop - v.height)) });
    sync();
    v?.addEventListener("resize", sync);
    v?.addEventListener("scroll", sync);
    return () => {
      window.removeEventListener("keydown", k);
      v?.removeEventListener("resize", sync);
      v?.removeEventListener("scroll", sync);
    };
  }, [open, onClose]);
  const ativa = open || mostrando;
  useEffect(() => {
    if (!ativa) return;
    travarRolagem();
    return soltarRolagem;
  }, [ativa]);
  if ((!open && !mostrando) || typeof document === "undefined") return null;
  // Vai para o <body>: dentro de um cartão com animação, o iPhone prendia a janela (fixa) ao cartão e ela aparecia no meio da página.
  return createPortal(
    <div ref={(n) => { if (n) raiz.current = n; }} className={`fixed left-0 right-0 z-50 flex items-end justify-center ${saindo ? "sheet-leaving" : ""}`} role="dialog" aria-modal aria-label={title}
      style={{ top: 0, bottom: 0 }}
      onFocusCapture={(e) => {
        const el = e.target as HTMLElement;
        if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
      }}>
      <div className="sheet-scrim absolute inset-0 bg-black/40" onClick={onClose} />
      {/* o teclado do iPhone deixa uma faixa embaixo da janela: ela é pintada com a cor da janela, a página não aparece */}
      {vv && vv.baixo > 0 && <div className="absolute inset-x-0 bottom-0 bg-[var(--sheet)]" style={{ height: vv.baixo }} aria-hidden />}
      <div className="sheet-in relative w-full max-w-[480px] overflow-y-auto overscroll-contain rounded-t-3xl px-4 pt-2"
        style={{ maxHeight: vv ? `${Math.min(vv.h - 8, vv.h * 0.94)}px` : "88vh", marginBottom: vv ? vv.baixo : 0, paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}>
        <div className="mx-auto mt-1 mb-3 h-1.5 w-10 rounded-full bg-line" />
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="min-w-0 text-[20px] leading-snug font-semibold break-words">{title}</h2>
          <button onClick={onClose} className="shrink-0 text-link font-semibold h-9 px-2">Fechar</button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

/** Área que expande e recolhe com animação (a altura anima de verdade, sem pular). */
export function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  return <div className="collapse" data-open={open} aria-hidden={!open}><div>{children}</div></div>;
}

/** Título que abre e fecha uma área. */
export function Expandir({ titulo, children, aberto = false, className = "" }: { titulo: React.ReactNode; children: React.ReactNode; aberto?: boolean; className?: string }) {
  const [on, setOn] = useState(aberto);
  return (
    <div className={className}>
      <button onClick={() => setOn(!on)} aria-expanded={on} className="w-full flex items-center justify-between text-link font-semibold py-1 text-left">
        <span>{titulo}</span>
        <span aria-hidden className="inline-grid shrink-0 transition-transform duration-300" style={{ transform: on ? "rotate(180deg)" : "none" }}><Icone n="abrir" tam={18} /></span>
      </button>
      <Collapse open={on}>{children}</Collapse>
    </div>
  );
}

// ---------- aviso rápido (com "Desfazer" quando dá para voltar) ----------
type ToastMsg = { text: string; undo?: () => void };
let pushToast: (m: ToastMsg) => void = () => {};
export const toast = (text: string, undo?: () => void) => pushToast({ text, undo });

/** Muda os dados e oferece "Desfazer" por 5 segundos (volta tudo como estava). */
export function act(text: string | (() => string), fn: (d: Data) => Data) {
  const desfaz = desfazerPara(getData());
  update(fn);
  toast(typeof text === "string" ? text : text(), desfaz);
}
export function Toaster() {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    pushToast = (m) => { setMsg(m); clearTimeout(t); t = setTimeout(() => setMsg(null), m.undo ? 5000 : 2600); };
  }, []);
  if (!msg) return null;
  return (
    <div role="status" className="fixed left-1/2 -translate-x-1/2 z-[60] bg-ink text-bg text-[15px] pl-4 pr-2 py-1.5 rounded-full shadow-lg max-w-[92vw] flex items-center gap-2"
      style={{ bottom: "calc(96px + env(safe-area-inset-bottom))" }}>
      <span className="py-1 leading-snug line-clamp-2">{msg.text}</span>
      {msg.undo ? (
        <button className="shrink-0 font-bold underline underline-offset-2 px-2 py-1" onClick={() => { msg.undo!(); setMsg(null); }}>
          Desfazer
        </button>
      ) : <span className="w-2" />}
    </div>
  );
}

/** Botão que abre o seletor de arquivos do iPhone. */
export function FilePick({ accept, label, onFile, onFiles, tone = "fill", className = "" }: {
  accept: string; label: string; onFile?: (f: File) => void; onFiles?: (f: File[]) => void; tone?: "fill" | "primary"; className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button tone={tone} className={className} onClick={() => ref.current?.click()}>{label}</Button>
      <input ref={ref} type="file" accept={accept} multiple={!!onFiles} className="hidden" onChange={(e) => {
        const fs = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (!fs.length) return;
        if (onFiles) onFiles(fs); else onFile?.(fs[0]);
      }} />
    </>
  );
}
