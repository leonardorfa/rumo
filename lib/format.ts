const fmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const fmt0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/**
 * Número digitado: "1.234,56", "12,5" e também "12.5" (o ponto só separa milhar quando vem em grupos de três).
 * É o leitor único dos campos de valor, peso, taxa e quantidade.
 */
export function lerNumero(v: string): number {
  const s = v.replace(/[\sR$]/g, "");
  if (s.lastIndexOf(",") > s.lastIndexOf(".")) return parseFloat(s.replace(/\./g, "").replace(",", "."));
  if (s.includes(",") || /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) return parseFloat(s.replace(/,/g, "").replace(/\.(?=\d{3}(\.|$))/g, ""));
  return parseFloat(s);
}

/** Eixo com números redondos: começo, fim e as marcas. `passos` troca os múltiplos (ex.: 15, 30 e 60 segundos). */
export function escala(lo: number, hi: number, passos?: number[]) {
  const vao = (hi - lo || Math.abs(hi) * 0.1 || 1) / 4;
  const p10 = 10 ** Math.floor(Math.log10(vao));
  const passo = (passos ?? [1, 2, 2.5, 5, 10].map((m) => m * p10)).find((p) => p >= vao * 0.999) ?? Math.ceil(vao / 600) * 600;
  const ini = Math.floor(lo / passo + 1e-9), fim = Math.max(ini + 1, Math.ceil(hi / passo - 1e-9));
  const ticks = Array.from({ length: fim - ini + 1 }, (_, i) => Math.round((ini + i) * passo * 1e6) / 1e6);
  return { ini: ticks[0], fim: ticks[ticks.length - 1], ticks };
}

/** Porcentagens inteiras que somam 100 (o arredondamento comum dava 99 ou 101). */
export function porcentos(vals: number[]): number[] {
  const total = vals.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return vals.map(() => 0);
  const ex = vals.map((v) => (v / total) * 100), out = ex.map(Math.floor);
  const sobra = 100 - out.reduce((a, b) => a + b, 0);
  ex.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, sobra).forEach(([, i]) => out[i]++);
  return out;
}

export const brl = (v: number) => fmt.format(v || 0);
export const brl0 = (v: number) => fmt0.format(v || 0);
/** Com sinal explícito: +R$ 10,00 / −R$ 10,00 */
export const brlSigned = (v: number) => (v >= 0 ? "+" : "−") + fmt.format(Math.abs(v));

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto",
  "setembro", "outubro", "novembro", "dezembro"];
export const monthName = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  const n = MONTHS[m - 1];
  return n[0].toUpperCase() + n.slice(1) + (y === new Date().getFullYear() ? "" : ` ${y}`);
};
export const shiftMonth = (key: string, delta: number) => {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
export const dayLabel = (iso: string) => {
  const s =
  new Date(iso + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" });
  return s[0].toUpperCase() + s.slice(1);
};
export const daysInMonth = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m, 0).getDate();
};

/** Hoje no fuso do aparelho (toISOString é UTC: depois das 21h já seria amanhã). */
export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
