// Pular corda: o cardio de cada dia. Tudo fica em `fit.corda`, então entra no backup.
import { localDay } from "./format";
import { fitOf } from "./life";
import type { Data } from "./types";

export const cordaOf = (d: Data) => ({ metaMin: 10, log: [] as { date: string; seg: number; pulos?: number }[], ...fitOf(d).corda });
const grava = (d: Data, patch: Partial<ReturnType<typeof cordaOf>>): Data => ({ ...d, fit: { ...fitOf(d), corda: { ...cordaOf(d), ...patch } } });

/** Soma uma sessão ao dia (dá para pular de manhã e de noite). */
export function registrarCorda(d: Data, date: string, seg: number, pulos = 0): Data {
  if (!(seg > 0) && !(pulos > 0)) return d;
  const log = cordaOf(d).log;
  const antes = log.find((x) => x.date === date);
  const p = (antes?.pulos ?? 0) + Math.max(0, Math.round(pulos));
  const dia = { date, seg: (antes?.seg ?? 0) + Math.max(0, Math.round(seg)), ...(p ? { pulos: p } : {}) };
  return grava(d, { log: [...log.filter((x) => x.date !== date), dia].sort((a, b) => (a.date < b.date ? -1 : 1)) });
}
export const apagarCorda = (d: Data, date: string): Data => grava(d, { log: cordaOf(d).log.filter((x) => x.date !== date) });
export const setMetaCorda = (d: Data, metaMin: number): Data => grava(d, { metaMin });

const menos = (iso: string, n: number) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() - n); return localDay(x); };
/** Dias seguidos pulando. Hoje ainda sem pular não quebra a sequência. */
export function sequenciaCorda(d: Data, hoje = localDay()): number {
  const dias = new Set(cordaOf(d).log.map((x) => x.date));
  let n = 0;
  for (let k = dias.has(hoje) ? 0 : 1; dias.has(menos(hoje, k)); k++) n++;
  return n;
}
/** Os últimos 7 dias, do mais antigo até hoje. */
export const semanaCorda = (d: Data, hoje = localDay()) =>
  Array.from({ length: 7 }, (_, i) => { const date = menos(hoje, 6 - i); return { date, seg: cordaOf(d).log.find((x) => x.date === date)?.seg ?? 0, feito: cordaOf(d).log.some((x) => x.date === date) }; });
