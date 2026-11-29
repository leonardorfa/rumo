// Cartão da corrida em imagem (1080 × 1350): mapa com o trajeto, números grandes e o ritmo de cada km.
// Desenho próprio do app, feito em canvas, para guardar ou compartilhar.
import { comprimento, fmtKm, fmtTempo, pace, paraPixel, parciais, pontoNoKm, tileSatelite, trecho, type LatLon } from "./corrida";
import type { Percurso } from "./percursos";
import type { Corrida } from "./types";

const W = 1080, H = 1350;
const FONTE = '"Plus Jakarta Sans", -apple-system, system-ui, sans-serif';
export const corDoRitmo = (p: number, media: number) => (p < media * 0.98 ? "#22e6a8" : p > media * 1.02 ? "#ff8a3d" : "#5b8cff");

/** "Corrida de domingo de manhã" (pela hora de início, se você anotou). */
export function tituloDaCorrida(c: Corrida): string {
  const dia = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][new Date(`${c.date}T12:00:00`).getDay()];
  const h = c.hora ? Number(c.hora.slice(0, 2)) : null;
  const turno = h === null ? "" : h < 5 ? " de madrugada" : h < 12 ? " de manhã" : h < 18 ? " à tarde" : " à noite";
  return `Corrida de ${dia}${turno}`;
}

/** Os números do cartão: os três principais e os extras que você anotou. */
export function numerosDoCartao(c: Corrida) {
  const n = (v: number) => v.toLocaleString("pt-BR");
  return {
    principais: [["Distância", fmtKm(c.km)], ["Ritmo", `${fmtTempo(pace(c))} /km`], ["Tempo", fmtTempo(c.seg)]] as [string, string][],
    extras: ([
      c.elev !== undefined && ["Subida", `${n(c.elev)} m`], c.kcal && ["Calorias", `${n(c.kcal)} kcal`],
      c.fc && ["Batimento", `${c.fc} bpm`], c.cad && ["Cadência", `${c.cad} ppm`],
    ].filter(Boolean) as [string, string][]),
  };
}

const imagem = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const i = new Image();
  const fim = setTimeout(() => ok(null), 8000);
  i.crossOrigin = "anonymous"; // sem isso o canvas não deixa salvar a imagem
  i.onload = () => { clearTimeout(fim); ok(i); };
  i.onerror = () => { clearTimeout(fim); ok(null); };
  i.src = src;
});

async function mapa(g: CanvasRenderingContext2D, c: Corrida, p: Percurso, satelite: boolean, y0: number, alt: number) {
  const lats = p.pts.map((x) => x[0]), lons = p.pts.map((x) => x[1]);
  const norte = Math.max(...lats), sul = Math.min(...lats), leste = Math.max(...lons), oeste = Math.min(...lons);
  // zoom fracionado: o percurso ocupa o quadro; os quadradinhos vêm do zoom inteiro mais próximo
  const a = paraPixel([norte, oeste], 0), b = paraPixel([sul, leste], 0);
  const escala = Math.min((W - 140) / (b[0] - a[0]), (alt - 120) / (b[1] - a[1]));
  const z = Math.min(18, Math.max(9, Math.round(Math.log2(escala))));
  const k = escala / 2 ** z;
  const centro = paraPixel([(norte + sul) / 2, (leste + oeste) / 2], z);
  const ox = centro[0] - W / 2 / k, oy = centro[1] - alt / 2 / k;
  const xy = (q: LatLon): [number, number] => { const [x, y] = paraPixel(q, z); return [(x - ox) * k, (y - oy) * k + y0]; };

  g.save();
  g.beginPath(); g.rect(0, y0, W, alt); g.clip();
  g.fillStyle = "#0d1738"; g.fillRect(0, y0, W, alt);
  if (satelite) {
    const pedidos: Promise<void>[] = [];
    for (let tx = Math.floor(ox / 256); tx * 256 < ox + W / k; tx++)
      for (let ty = Math.floor(oy / 256); ty * 256 < oy + alt / k; ty++)
        pedidos.push(imagem(tileSatelite(z, tx, ty)).then((i) => { if (i) g.drawImage(i, (tx * 256 - ox) * k, (ty * 256 - oy) * k + y0, 256 * k + 1, 256 * k + 1); }));
    await Promise.all(pedidos);
    g.fillStyle = "rgba(4, 9, 28, 0.28)"; g.fillRect(0, y0, W, alt);
  }
  const linha = (pts: LatLon[], cor: string, esp: number) => {
    g.beginPath(); pts.forEach((q, i) => { const [x, y] = xy(q); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.strokeStyle = cor; g.lineWidth = esp; g.lineJoin = "round"; g.lineCap = "round"; g.stroke();
  };
  linha(p.pts, "rgba(255,255,255,0.45)", 6);
  // o que você correu, km a km, na cor do ritmo (voltas repetidas desenham por cima: basta uma de cada)
  const voltas = p.volta ? comprimento(p.pts) : 2 * comprimento(p.pts);
  const ps = parciais(c);
  let de = 0;
  const pedacos = ps.map((x) => { const t = { de, ate: de + x.km, cor: corDoRitmo(x.pace, pace(c)) }; de += x.km; return t; }).filter((t) => t.de < voltas);
  for (const t of pedacos) linha(trecho(p, t.de, Math.min(t.ate, voltas)), "rgba(0,0,0,0.65)", 22);
  for (const t of pedacos) linha(trecho(p, t.de, Math.min(t.ate, voltas)), t.cor, 13);
  const bola = (q: LatLon, cor: string, raio: number, texto = "") => {
    const [x, y] = xy(q);
    g.beginPath(); g.arc(x, y, raio, 0, 2 * Math.PI); g.fillStyle = cor; g.fill(); g.lineWidth = 4; g.strokeStyle = "#fff"; g.stroke();
    if (texto) { g.fillStyle = "#fff"; g.font = `800 20px ${FONTE}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(texto, x, y + 1); }
  };
  for (let i = 1; i < Math.min(c.km, voltas); i++) bola(pontoNoKm(p, i), "#13224f", 18, String(i));
  bola(p.pts[0], "#22e6a8", 15);
  bola(pontoNoKm(p, c.km), "#ff3d71", 15);
  g.restore();
  g.textBaseline = "alphabetic";
  g.fillStyle = "rgba(255,255,255,0.7)"; g.font = `500 17px ${FONTE}`; g.textAlign = "right";
  g.fillText(`${satelite ? "Imagem: Esri, Maxar · " : ""}Traçado: © OpenStreetMap`, W - 16, y0 + alt - 12);
}

function barras(g: CanvasRenderingContext2D, c: Corrida, y0: number, alt: number) {
  const ps = parciais(c), media = pace(c);
  const rapido = Math.min(...ps.map((x) => x.pace)), lento = Math.max(...ps.map((x) => x.pace));
  const passo = (W - 120) / ps.length, larg = Math.min(110, passo * 0.72);
  const cada = Math.ceil(ps.length / 10); // com muitos km, escreve só alguns
  g.textAlign = "left"; g.fillStyle = "#a9b9dc"; g.font = `700 24px ${FONTE}`;
  g.fillText(ps.every((x) => x.estimado) ? "Ritmo de cada km (estimado)" : "Ritmo de cada km", 60, y0);
  ps.forEach((x, i) => {
    const parte = lento === rapido ? 0.75 : 0.4 + (0.6 * (lento - x.pace)) / (lento - rapido); // mais rápido = barra mais alta
    const h = (alt - 100) * parte, xm = 60 + passo * i + passo / 2, base = y0 + alt - 40;
    g.fillStyle = corDoRitmo(x.pace, media);
    g.beginPath(); g.roundRect?.(xm - larg / 2, base - h, larg, h, Math.min(10, larg / 3)); if (!g.roundRect) g.rect(xm - larg / 2, base - h, larg, h); g.fill();
    if (i % cada === 0) {
      g.textAlign = "center";
      g.fillStyle = "#fff"; g.font = `700 22px ${FONTE}`; g.fillText(fmtTempo(x.pace), xm, base - h - 10);
      g.fillStyle = "#8093ba"; g.font = `600 20px ${FONTE}`; g.fillText(x.km < 1 ? `+${x.km.toLocaleString("pt-BR")}` : `km ${x.n}`, xm, base + 30);
    }
  });
}

export async function desenharCartao(c: Corrida, p: Percurso | undefined, satelite: boolean): Promise<HTMLCanvasElement> {
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!;
  try { await document.fonts?.ready; } catch { /* usa a fonte do aparelho */ }
  const fundo = g.createLinearGradient(0, 0, W, H);
  fundo.addColorStop(0, "#0b1b4d"); fundo.addColorStop(0.5, "#060d27"); fundo.addColorStop(1, "#071a33");
  g.fillStyle = fundo; g.fillRect(0, 0, W, H);

  g.textAlign = "left"; g.fillStyle = "#fff"; g.font = `800 54px ${FONTE}`;
  g.fillText(tituloDaCorrida(c), 60, 92);
  g.fillStyle = "#a9b9dc"; g.font = `500 28px ${FONTE}`;
  g.fillText([c.date.split("-").reverse().join("/"), c.hora, p?.nome].filter(Boolean).join("  ·  "), 60, 140, W - 120);

  const altMapa = p ? 640 : 0;
  if (p) await mapa(g, c, p, satelite, 176, altMapa);
  let y = 176 + altMapa + 60;
  const { principais, extras } = numerosDoCartao(c);
  principais.forEach(([rotulo, valor], i) => {
    const x = 60 + i * 330;
    g.textAlign = "left"; g.fillStyle = "#8093ba"; g.font = `600 26px ${FONTE}`; g.fillText(rotulo, x, y);
    g.fillStyle = "#fff"; g.font = `800 56px ${FONTE}`; g.fillText(valor, x, y + 64, 305);
  });
  y += 130;
  if (extras.length) {
    extras.forEach(([rotulo, valor], i) => {
      const x = 60 + i * 248;
      g.fillStyle = "#8093ba"; g.font = `600 22px ${FONTE}`; g.fillText(rotulo, x, y);
      g.fillStyle = "#eef3ff"; g.font = `700 34px ${FONTE}`; g.fillText(valor, x, y + 42, 230);
    });
    y += 104;
  }
  barras(g, c, y, H - y - 50);
  g.textAlign = "right"; g.fillStyle = "#22d3ee"; g.font = `800 30px ${FONTE}`; g.fillText("Órbita", W - 40, H - 22);
  return cv;
}
