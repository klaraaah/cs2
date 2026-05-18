"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { MapControlView } from "@/components/mapcontrol/mapcontrol-view";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import type { MapDefinition, ZoneControl } from "@/lib/mapzones/zones";

interface MapControlData {
  mapName: string;
  mapDef: MapDefinition | null;
  heatmapCt: number[][];
  heatmapT:  number[][];
  zoneControl: ZoneControl[];
  totalPositions: number;
}

export default function MapControlPage() {
  const params = useParams();
  const demoId = params.id as string;

  const [data, setData] = useState<MapControlData | null>(null);
  const [loading, setLoading] = useState(true);
  const [side, setSide] = useState<"ct" | "t" | "both">("both");

  useEffect(() => {
    fetch(`/api/demos/${demoId}/mapcontrol`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [demoId]);

  return (
    <div className="flex flex-col">
      <Header title="Kontrola mapy" description="Heatmapa pohybu hráčů a percentuální kontrola zón" />
      <div className="p-6 space-y-6">
        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Načítám data mapy…
          </div>
        ) : !data ? (
          <p className="text-muted-foreground">Data nejsou k dispozici.</p>
        ) : (
          <>
            {/* Přepínač strany */}
            <div className="flex gap-2">
              {(["both", "ct", "t"] as const).map((s) => (
                <Button
                  key={s}
                  size="sm"
                  variant={side === s ? "default" : "outline"}
                  onClick={() => setSide(s)}
                >
                  {s === "both" ? "Obě strany" : s === "ct" ? "CT strana" : "T strana"}
                </Button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Mapa */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    {data.mapName.replace("de_", "").toUpperCase()} – heatmapa
                  </CardTitle>
                  <CardDescription>
                    Heatmapa pozic hráčů ({data.totalPositions.toLocaleString()} vzorků)
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <MapControlView
                    mapDef={data.mapDef}
                    heatmapCt={data.heatmapCt}
                    heatmapT={data.heatmapT}
                    zoneControl={data.zoneControl}
                    showSide={side}
                  />
                </CardContent>
              </Card>

              {/* Statistiky zón */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Statistiky zón</CardTitle>
                  <CardDescription>Průměrná kontrola za celý zápas</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {data.zoneControl.map((z) => (
                      <div key={z.zoneId} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-medium">{z.zoneName}</span>
                          <span className={
                            z.dominant === "ct" ? "text-sky-400 text-xs" :
                            z.dominant === "t"  ? "text-orange-400 text-xs" :
                            "text-muted-foreground text-xs"
                          }>
                            {z.dominant === "ct" ? "Dominuje CT" : z.dominant === "t" ? "Dominuje T" : "Sporná"}
                          </span>
                        </div>
                        <div className="flex h-2 rounded-full overflow-hidden gap-px">
                          <div className="bg-sky-500 transition-all" style={{ width: `${z.ctPercent}%` }} />
                          <div className="bg-orange-500 transition-all" style={{ width: `${z.tPercent}%` }} />
                        </div>
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span className="text-sky-400">CT {z.ctPercent}%</span>
                          <span className="text-orange-400">T {z.tPercent}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            <p className="text-xs text-muted-foreground">
              Poznámka: Souřadnice zón jsou schematické (MVP aproximace). Pro přesnou vizualizaci
              je potřeba mapovat skutečné CS2 world-space souřadnice.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
