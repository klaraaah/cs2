"use client";

import { useEffect, useRef } from "react";
import type { MapDefinition, ZoneControl } from "@/lib/mapzones/zones";

interface MapControlViewProps {
  mapDef: MapDefinition | null;
  heatmapCt: number[][];
  heatmapT: number[][];
  zoneControl: ZoneControl[];
  showSide?: "ct" | "t" | "both";
}

export function MapControlView({
  mapDef,
  heatmapCt,
  heatmapT,
  zoneControl,
  showSide = "both",
}: MapControlViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const GRID = heatmapCt.length;
    const cellW = W / GRID;
    const cellH = H / GRID;

    ctx.clearRect(0, 0, W, H);

    // Tmavé pozadí
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, W, H);

    // Heatmapa
    const maxVal = Math.max(
      ...heatmapCt.flat(),
      ...heatmapT.flat(),
      1
    );

    for (let row = 0; row < GRID; row++) {
      for (let col = 0; col < GRID; col++) {
        const ctVal = heatmapCt[row]?.[col] ?? 0;
        const tVal  = heatmapT[row]?.[col]  ?? 0;

        if (showSide === "ct" || showSide === "both") {
          const alpha = (ctVal / maxVal) * 0.7;
          ctx.fillStyle = `rgba(14, 165, 233, ${alpha})`; // CT = modrá
          ctx.fillRect(col * cellW, row * cellH, cellW, cellH);
        }
        if (showSide === "t" || showSide === "both") {
          const alpha = (tVal / maxVal) * 0.7;
          ctx.fillStyle = `rgba(249, 115, 22, ${alpha})`; // T = oranžová
          ctx.fillRect(col * cellW, row * cellH, cellW, cellH);
        }
      }
    }

    // Mřížka
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID; i++) {
      ctx.beginPath(); ctx.moveTo(i * cellW, 0); ctx.lineTo(i * cellW, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * cellH); ctx.lineTo(W, i * cellH); ctx.stroke();
    }

    // Zóny z mapDef (schematické)
    if (mapDef) {
      const scaleX = W / 1000;
      const scaleY = H / 1000;
      for (const zone of mapDef.zones) {
        ctx.strokeStyle = zone.color + "99";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(
          zone.x * scaleX,
          zone.y * scaleY,
          zone.width * scaleX,
          zone.height * scaleY
        );
        ctx.fillStyle = zone.color + "22";
        ctx.fillRect(
          zone.x * scaleX,
          zone.y * scaleY,
          zone.width * scaleX,
          zone.height * scaleY
        );
        // Název zóny
        ctx.fillStyle = "#ffffff99";
        ctx.font = `${Math.max(9, 11 * scaleX)}px Inter,sans-serif`;
        ctx.fillText(
          zone.shortName,
          zone.x * scaleX + 4,
          zone.y * scaleY + 14
        );
      }
    }
  }, [mapDef, heatmapCt, heatmapT, showSide]);

  return (
    <div className="space-y-4">
      {/* Mapa canvas */}
      <div className="rounded-lg border border-border overflow-hidden">
        <canvas
          ref={canvasRef}
          width={500}
          height={500}
          className="w-full max-w-lg mx-auto block"
          style={{ imageRendering: "pixelated" }}
        />
      </div>

      {/* Legenda */}
      <div className="flex gap-6 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-sky-500 inline-block" /> CT strana
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-orange-500 inline-block" /> T strana
        </span>
      </div>

      {/* Kontrola zón */}
      {zoneControl.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium">Kontrola zón</h4>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {zoneControl.map((z) => (
              <div key={z.zoneId} className="rounded-md border border-border p-2 text-xs space-y-1">
                <div className="font-medium">{z.zoneName}</div>
                <div className="flex gap-1 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-sky-500" style={{ width: `${z.ctPercent}%` }} />
                  <div className="bg-orange-500" style={{ width: `${z.tPercent}%` }} />
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span className="text-sky-400">{z.ctPercent}%</span>
                  <span className={
                    z.dominant === "ct" ? "text-sky-400" :
                    z.dominant === "t"  ? "text-orange-400" :
                    "text-muted-foreground"
                  }>
                    {z.dominant === "ct" ? "CT" : z.dominant === "t" ? "T" : "="}
                  </span>
                  <span className="text-orange-400">{z.tPercent}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
