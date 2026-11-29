// As metas num formato só (para o Início e para a lista de Metas): dinheiro, saúde e pessoais.
import { brl0, monthName } from "./format";
import { fitOf, goalStatus } from "./life";
import { moneyParts } from "./store";
import { corridasOf, MEIA_KM, planoDe } from "./corrida";
import type { Data, Goal } from "./types";

export type AreaMeta = "financeiras" | "saude" | "pessoais";
export interface MetaResumo {
  id: string; titulo: string; falta: string; pct: number; area: AreaMeta; icone: "carteira" | "corrida" | "dinheiro" | "balanca" | "alvo"; cor: string;
  goal?: Goal; // metas que você criou
  vai?: "atual" | "corrida"; // metas automáticas abrem a tela onde são calculadas
}
const pct = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);
const num = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export function metasResumo(d: Data, hoje = new Date()): MetaResumo[] {
  const out: MetaResumo[] = [];
  const c = d.config;
  if (c.goalAmount > 0) {
    const tem = moneyParts(d, hoje).total;
    out.push({
      id: "principal", area: "financeiras", icone: "carteira", cor: "var(--s2)", vai: "atual",
      titulo: `${brl0(c.goalAmount)} até ${monthName(c.goalDeadline).toLowerCase()}`,
      pct: pct(tem, c.goalAmount), falta: tem >= c.goalAmount ? "Meta batida" : `Faltam ${brl0(c.goalAmount - tem)}`,
    });
  }
  const p = planoDe(d);
  if (p.prova) {
    const maior = Math.max(0, ...corridasOf(d).map((x) => x.km));
    out.push({
      id: "meia", area: "saude", icone: "corrida", cor: "var(--s1)", vai: "corrida", titulo: "Meia maratona",
      pct: pct(maior, MEIA_KM), falta: maior >= MEIA_KM ? "Distância alcançada" : `Maior corrida: ${num(maior)} de ${num(MEIA_KM)} km`,
    });
  }
  for (const g of [...(d.goals ?? [])].sort((a, b) => (a.deadline < b.deadline ? -1 : 1))) {
    const s = goalStatus(d, g, hoje);
    const area: AreaMeta = g.kind === "net" ? "financeiras" : g.kind === "weight" ? "saude" : "pessoais";
    const un = (v: number) => (g.unit === "R$" ? brl0(v) : `${num(v)} ${g.unit}`);
    out.push({
      id: g.id, goal: g, area, titulo: g.title, pct: s.pct,
      falta: s.batida ? "Meta batida" : `Faltam ${un(Math.abs(g.target - s.atual))}`,
      icone: g.kind === "net" ? "dinheiro" : g.kind === "weight" ? "balanca" : "alvo",
      cor: g.kind === "net" ? "var(--s2)" : g.kind === "weight" ? "var(--s1)" : "var(--s5)",
    });
  }
  return out;
}

/** Para o Início: o que ainda não foi batido vem primeiro. */
export const metasEmDestaque = (d: Data) => [...metasResumo(d)].sort((a, b) => Number(a.pct >= 100) - Number(b.pct >= 100));

/** Treinos feitos sobre os previstos nas últimas semanas (0 a 100), só com o que você registrou. */
export const constancia = (d: Data, semanas: number, hoje = new Date()) => {
  const previstos = Object.keys(fitOf(d).days).length * semanas;
  if (!previstos) return null;
  const inicio = new Date(hoje); inicio.setDate(inicio.getDate() - 7 * semanas + 1);
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const feitos = new Set(fitOf(d).workouts.filter((w) => w.date >= iso(inicio) && w.date <= iso(hoje)).map((w) => w.date)).size;
  return Math.min(100, Math.round((feitos / previstos) * 100));
};
