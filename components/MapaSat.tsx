"use client";

// Mapa de satélite sem biblioteca: monta os quadradinhos (projeção Mercator) e desenha o percurso por cima.
// As imagens vêm do Esri World Imagery; dá para desligar e ficar só com o desenho.
import { useEffect, useRef, useState } from "react";
import type { LatLon } from "@/lib/corrida";

const T = 256;
const ESRI = (z: number, x: number, y: number) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
export const paraPixel = ([lat, lon]: LatLon, z: number): [number, number] => {
  const m = T * 2 ** z, s = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * m, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * m];
};
export const paraLatLon = ([x, y]: [number, number], z: number): LatLon => {
  const m = T * 2 ** z;
  return [(Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / m))) * 180) / Math.PI, (x / m) * 360 - 180];
};

export interface Marco { p: LatLon; rotulo: string; cor: string; forte?: boolean }

export default function MapaSat({ pts, destaque, marcos = [], satelite = true, onTocar, centro, altura = 320 }: {
  pts: LatLon[]; destaque?: LatLon[]; marcos?: Marco[]; satelite?: boolean; onTocar?: (p: LatLon) => void; centro?: LatLon; altura?: number;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const [meio, setMeio] = useState<LatLon | null>(null);
  const arrasto = useRef<{ x: number; y: number; px: [number, number]; moveu: boolean } | null>(null);
  // acompanha a largura (virar o iPhone, redimensionar a janela)
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setW(el.clientWidth);
    medir();
    const o = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    o?.observe(el);
    return () => o?.disconnect();
  }, []);

  // enquadra o percurso inteiro (sem percurso, mostra o centro pedido)
  const base: LatLon[] = pts.length ? pts : [centro ?? [-15.7939, -47.8828]];
  const lats = base.map((p) => p[0]), lons = base.map((p) => p[1]);
  const norte = Math.max(...lats), sul = Math.min(...lats), leste = Math.max(...lons), oeste = Math.min(...lons);
  let fit = 17;
  while (fit > 9) {
    const a = paraPixel([norte, oeste], fit), b = paraPixel([sul, leste], fit);
    if (b[0] - a[0] <= w - 50 && b[1] - a[1] <= altura - 50) break;
    fit--;
  }
  // desenhando um percurso o enquadramento fica parado, senão o mapa pularia a cada toque
  const z = zoom ?? (onTocar ? 15 : fit);
  const c: LatLon = meio ?? (onTocar ? centro ?? base[0] : [(norte + sul) / 2, (leste + oeste) / 2]);
  const [cx, cy] = paraPixel(c, z);
  const ox = cx - w / 2, oy = cy - altura / 2;
  const xy = (p: LatLon) => { const [x, y] = paraPixel(p, z); return [x - ox, y - oy] as const; };
  const linha = (ps: LatLon[]) => ps.map((p) => xy(p).map((v) => v.toFixed(1)).join(",")).join(" ");
  const arrastavel = !!onTocar || z > fit;

  const tiles: { k: string; src: string; left: number; top: number }[] = [];
  if (w && satelite)
    for (let tx = Math.floor(ox / T); tx * T < ox + w; tx++)
      for (let ty = Math.floor(oy / T); ty * T < oy + altura; ty++) tiles.push({ k: `${z}/${tx}/${ty}`, src: ESRI(z, tx, ty), left: tx * T - ox, top: ty * T - oy });

  const mudaZoom = (d: number) => { setMeio(c); setZoom(Math.min(18, Math.max(9, z + d))); };

  return (
    <div>
      <div ref={caixa} className="relative overflow-hidden rounded-2xl bg-fill select-none" style={{ height: altura, touchAction: arrastavel ? "none" : "auto", cursor: onTocar ? "crosshair" : undefined }}
        onPointerDown={(e) => { arrasto.current = { x: e.clientX, y: e.clientY, px: [cx, cy], moveu: false }; e.currentTarget.setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e) => {
          const a = arrasto.current;
          if (!a) return;
          const dx = e.clientX - a.x, dy = e.clientY - a.y;
          if (Math.hypot(dx, dy) > 8) a.moveu = true;
          if (a.moveu && arrastavel) { setZoom(z); setMeio(paraLatLon([a.px[0] - dx, a.px[1] - dy], z)); }
        }}
        onPointerUp={(e) => {
          const a = arrasto.current;
          arrasto.current = null;
          if (!a || a.moveu || !onTocar) return;
          const r = e.currentTarget.getBoundingClientRect();
          // a janela pode estar em animação (escalada): converte para o tamanho real do mapa
          const x = ((e.clientX - r.left) / r.width) * w, y = ((e.clientY - r.top) / r.height) * altura;
          setZoom(z); setMeio(c);
          onTocar(paraLatLon([ox + x, oy + y], z));
        }}
        onPointerCancel={() => { arrasto.current = null; }}>
        {tiles.map((t) => <img key={t.k} src={t.src} alt="" draggable={false} className="absolute max-w-none" style={{ left: t.left, top: t.top, width: T, height: T }} />)}
        {w > 0 && (
          <svg width={w} height={altura} className="absolute inset-0" role="img" aria-label="Mapa do percurso">
            {pts.length > 1 && <polyline points={linha(pts)} fill="none" stroke="#000" strokeOpacity=".55" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" />}
            {pts.length > 1 && <polyline points={linha(pts)} fill="none" stroke="#ffd23f" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />}
            {destaque && destaque.length > 1 && <polyline points={linha(destaque)} fill="none" stroke="#ff3d71" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" />}
            {pts.length > 0 && <circle cx={xy(pts[0])[0]} cy={xy(pts[0])[1]} r="6" fill="#22e6a8" stroke="#000" strokeWidth="2" />}
            {marcos.map((m, i) => {
              const [x, y] = xy(m.p);
              return (
                <g key={i}>
                  <circle cx={x} cy={y} r={m.forte ? 13 : 10} fill={m.cor} stroke="#fff" strokeWidth={m.forte ? 3 : 1.5} />
                  <text x={x} y={y + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff" style={{ paintOrder: "stroke" }} stroke="#000" strokeWidth="2">{m.rotulo}</text>
                </g>
              );
            })}
          </svg>
        )}
        <div className="absolute right-2 top-2 flex flex-col gap-1" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <button className="w-9 h-9 rounded-full bg-black/60 text-white text-[18px]" aria-label="Aproximar" onClick={() => mudaZoom(1)}>+</button>
          <button className="w-9 h-9 rounded-full bg-black/60 text-white text-[18px]" aria-label="Afastar" onClick={() => mudaZoom(-1)}>−</button>
          <button className="w-9 h-9 rounded-full bg-black/60 text-white text-[14px]" aria-label="Voltar a ver tudo" onClick={() => { setZoom(null); setMeio(null); }}>⤢</button>
        </div>
      </div>
      <p className="text-[10px] text-ink3 mt-1 text-right">{satelite ? "Imagem: Esri, Maxar, Earthstar Geographics · " : ""}Traçado: © OpenStreetMap</p>
    </div>
  );
}
