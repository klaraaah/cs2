"use client";

/**
 * Upload stránka – ingestion hub pro CS2 demo soubory.
 *
 * Tři způsoby přidání dema:
 *  1. Přímý upload .dem souboru (drag & drop nebo výběr souboru)
 *  2. Import z FACEIT URL (match room link)
 *  3. Import z přímé URL (public .dem download link)
 *
 * Upload flow:
 *  - XMLHttpRequest pro reálný upload progress (0–100%)
 *  - SSE nebo polling pro parsing progress
 *  - Přesměrování na detail dema po dokončení
 */

import { useState, useCallback, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Upload,
  FileVideo,
  Loader2,
  AlertCircle,
  CheckCircle,
  Link2,
  ExternalLink,
  Clock,
  X,
  RefreshCw,
} from "lucide-react";
import { Header } from "@/components/layout/header";
import {
  Card, CardContent, CardHeader, CardTitle,
  CardDescription, CardFooter,
} from "@/components/ui/card";
import { Button }   from "@/components/ui/button";
import { Input }    from "@/components/ui/input";
import { Label }    from "@/components/ui/label";
import { Badge }    from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue,
} from "@/components/ui/select";
import Link from "next/link";

// ─── Konstanty ────────────────────────────────────────────────

const MAPS = [
  { value: "de_mirage",   label: "Mirage"   },
  { value: "de_inferno",  label: "Inferno"  },
  { value: "de_ancient",  label: "Ancient"  },
  { value: "de_nuke",     label: "Nuke"     },
  { value: "de_dust2",    label: "Dust II"  },
  { value: "de_overpass", label: "Overpass" },
  { value: "de_vertigo",  label: "Vertigo"  },
  { value: "de_anubis",   label: "Anubis"   },
];

const MAX_FILE_SIZE_MB = 200;
const POLL_INTERVAL_MS = 2500;

// ─── Typy ─────────────────────────────────────────────────────

type UploadPhase =
  | "idle"
  | "uploading"   // Přenos souboru na server (XHR)
  | "queued"      // Soubor nahrán, čeká ve frontě
  | "parsing"     // Worker parsuje soubor
  | "analyzing"   // Post-parse analýza
  | "done"        // Vše hotovo
  | "error";

interface ParseProgress {
  status:      string;
  progress:    number;
  step:        string;
  message:     string;
}

interface RecentDemo {
  id:        string;
  mapName:   string;
  status:    string;
  filename:  string;
  createdAt: string;
  match?: { scoreCt: number; scoreT: number; teamCtName: string; teamTName: string } | null;
}

// ─── Helpers ──────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes < 1024)        return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getMapLabel(mapId: string): string {
  return MAPS.find((m) => m.value === mapId)?.label ?? mapId.replace("de_", "");
}

function getStatusBadge(status: string) {
  const map: Record<string, { variant: any; label: string }> = {
    DONE:       { variant: "success",     label: "Hotovo"       },
    UPLOADED:   { variant: "info",        label: "Nahráno"      },
    QUEUED:     { variant: "info",        label: "Ve frontě"    },
    PARSING:    { variant: "info",        label: "Parsování"    },
    ANALYZING:  { variant: "info",        label: "Analýza"      },
    ERROR:      { variant: "destructive", label: "Chyba"        },
    PENDING:    { variant: "warning",     label: "Čeká"         },
    PROCESSING: { variant: "info",        label: "Zpracovává"   },
  };
  return map[status] ?? { variant: "muted", label: status };
}

// ─── Komponenta: Progress bar ─────────────────────────────────

function ProgressBar({
  pct, label, sublabel,
}: { pct: number; label: string; sublabel?: string }) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">{pct}%</span>
      </div>
      <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
      {sublabel && (
        <p className="text-xs text-muted-foreground">{sublabel}</p>
      )}
    </div>
  );
}

// ─── Komponenta: Metadata fields (sdílené) ───────────────────

function MetadataFields({
  mapName, setMapName, matchType, setMatchType,
}: {
  mapName: string;
  setMapName: (v: string) => void;
  matchType: string;
  setMatchType: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="space-y-2">
        <Label>Mapa</Label>
        <Select value={mapName} onValueChange={setMapName}>
          <SelectTrigger>
            <SelectValue placeholder="Vyberte mapu" />
          </SelectTrigger>
          <SelectContent>
            {MAPS.map((m) => (
              <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Typ zápasu</Label>
        <Select value={matchType} onValueChange={setMatchType}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="SCRIM">Scrim</SelectItem>
            <SelectItem value="OFFICIAL">Oficiální zápas</SelectItem>
            <SelectItem value="PRAXI">Trénink</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

// ─── Hlavní komponenta ────────────────────────────────────────

export default function UploadPage() {
  const router = useRouter();

  // ── Sdílený stav ─────────────────────────────────────────────
  const [phase,       setPhase]       = useState<UploadPhase>("idle");
  const [error,       setError]       = useState("");
  const [demoId,      setDemoId]      = useState("");
  const [uploadPct,   setUploadPct]   = useState(0);
  const [parseProgress, setParseProgress] = useState<ParseProgress | null>(null);
  const [recentDemos, setRecentDemos] = useState<RecentDemo[]>([]);

  // ── Upload tab ────────────────────────────────────────────────
  const [file,          setFile]          = useState<File | null>(null);
  const [mapName,       setMapName]       = useState("de_mirage");
  const [matchType,     setMatchType]     = useState("SCRIM");
  const [dragOver,      setDragOver]      = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── FACEIT tab ────────────────────────────────────────────────
  const [faceitUrl,     setFaceitUrl]     = useState("");
  const [faceitMap,     setFaceitMap]     = useState("de_mirage");
  const [faceitType,    setFaceitType]    = useState("OFFICIAL");

  // ── URL import tab ────────────────────────────────────────────
  const [directUrl,     setDirectUrl]     = useState("");
  const [directMap,     setDirectMap]     = useState("de_mirage");
  const [directType,    setDirectType]    = useState("SCRIM");

  // ── Polling ref ───────────────────────────────────────────────
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Načtení posledních dem ────────────────────────────────────
  useEffect(() => {
    fetchRecentDemos();
  }, []);

  async function fetchRecentDemos() {
    try {
      const res  = await fetch("/api/demos?limit=5");
      if (!res.ok) return;
      const data = await res.json();
      setRecentDemos(data.demos ?? []);
    } catch {
      // Ignorovat – není kritické
    }
  }

  // ── Polling parsování stavu ───────────────────────────────────
  function startPolling(id: string) {
    if (pollRef.current) clearInterval(pollRef.current);

    pollRef.current = setInterval(async () => {
      try {
        const res  = await fetch(`/api/demos/${id}`);
        if (!res.ok) return;
        const data = await res.json();
        const demo = data.demo;
        if (!demo) return;

        const s = demo.status as string;

        if (s === "PARSING" || s === "PROCESSING") {
          setPhase("parsing");
          const jobProgress = demo.jobs?.[0]?.progress ?? 30;
          setParseProgress({
            status:   s,
            progress: jobProgress,
            step:     "parsing_rounds",
            message:  "Parsování kol a událostí…",
          });
        } else if (s === "ANALYZING") {
          setPhase("analyzing");
          setParseProgress({
            status:   s,
            progress: 85,
            step:     "analyzing",
            message:  "Analýza ekonomiky a kontroly mapy…",
          });
        } else if (s === "DONE") {
          clearInterval(pollRef.current!);
          setPhase("done");
          setParseProgress({ status: "DONE", progress: 100, step: "done", message: "Hotovo!" });
          fetchRecentDemos();
        } else if (s === "ERROR") {
          clearInterval(pollRef.current!);
          setPhase("error");
          setError(demo.jobs?.[0]?.errorMsg ?? "Parsování selhalo");
        }
      } catch {
        // Ignorovat dočasné chyby sítě
      }
    }, POLL_INTERVAL_MS);
  }

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // ── Drag & drop handlers ──────────────────────────────────────
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) validateAndSetFile(f);
  }, []);

  function validateAndSetFile(f: File) {
    if (!f.name.toLowerCase().endsWith(".dem")) {
      setError("Soubor musí mít příponu .dem");
      return;
    }
    if (f.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setError(`Soubor je příliš velký (${formatBytes(f.size)}). Maximum: ${MAX_FILE_SIZE_MB} MB`);
      return;
    }
    setError("");
    setFile(f);
  }

  // ── Upload přes XHR (pro progress tracking) ───────────────────
  async function handleFileUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) { setError("Vyberte .dem soubor"); return; }

    setError("");
    setPhase("uploading");
    setUploadPct(0);

    const formData = new FormData();
    formData.append("file",      file);
    formData.append("mapName",   mapName);
    formData.append("matchType", matchType);

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      // ── Upload progress ────────────────────────────────────────
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          setUploadPct(Math.round((e.loaded / e.total) * 100));
        }
      };

      xhr.onload = () => {
        if (xhr.status === 201) {
          try {
            const data = JSON.parse(xhr.responseText);
            setDemoId(data.demoId);
            setUploadPct(100);
            setPhase("queued");
            startPolling(data.demoId);
            resolve();
          } catch {
            reject(new Error("Neplatná odpověď serveru"));
          }
        } else {
          try {
            const data = JSON.parse(xhr.responseText);
            reject(new Error(data.error ?? `HTTP ${xhr.status}`));
          } catch {
            reject(new Error(`HTTP ${xhr.status}`));
          }
        }
      };

      xhr.onerror = () => reject(new Error("Síťová chyba při nahrávání"));
      xhr.ontimeout = () => reject(new Error("Timeout při nahrávání"));

      xhr.open("POST", "/api/demos/upload");
      xhr.timeout = 10 * 60 * 1000; // 10 minut timeout
      xhr.send(formData);
    }).catch((err: Error) => {
      setPhase("error");
      setError(err.message);
    });
  }

  // ── FACEIT import ─────────────────────────────────────────────
  async function handleFaceitImport(e: React.FormEvent) {
    e.preventDefault();
    if (!faceitUrl.trim()) { setError("Vložte FACEIT URL"); return; }

    setError("");
    setPhase("uploading"); // Re-use uploading state pro "stahování"
    setUploadPct(0);

    // Simulace stahování progress (nemáme přesná data)
    const progressInterval = setInterval(() => {
      setUploadPct((p) => Math.min(p + 3, 90));
    }, 300);

    try {
      const res = await fetch("/api/demos/import", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          source:    "faceit",
          url:       faceitUrl,
          mapName:   faceitMap,
          matchType: faceitType,
        }),
      });

      clearInterval(progressInterval);
      setUploadPct(100);

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }

      const data = await res.json();
      setDemoId(data.demoId);
      setPhase("queued");
      startPolling(data.demoId);
    } catch (err: unknown) {
      clearInterval(progressInterval);
      setPhase("error");
      setError(err instanceof Error ? err.message : "Import selhal");
    }
  }

  // ── URL import ────────────────────────────────────────────────
  async function handleUrlImport(e: React.FormEvent) {
    e.preventDefault();
    if (!directUrl.trim()) { setError("Vložte URL"); return; }

    setError("");
    setPhase("uploading");
    setUploadPct(0);

    const progressInterval = setInterval(() => {
      setUploadPct((p) => Math.min(p + 2, 90));
    }, 400);

    try {
      const res = await fetch("/api/demos/import", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          source:    "url",
          url:       directUrl,
          mapName:   directMap,
          matchType: directType,
        }),
      });

      clearInterval(progressInterval);
      setUploadPct(100);

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }

      const data = await res.json();
      setDemoId(data.demoId);
      setPhase("queued");
      startPolling(data.demoId);
    } catch (err: unknown) {
      clearInterval(progressInterval);
      setPhase("error");
      setError(err instanceof Error ? err.message : "Import selhal");
    }
  }

  // ── Reset ──────────────────────────────────────────────────────
  function reset() {
    setPhase("idle");
    setError("");
    setFile(null);
    setUploadPct(0);
    setParseProgress(null);
    setFaceitUrl("");
    setDirectUrl("");
    if (pollRef.current) clearInterval(pollRef.current);
    fetchRecentDemos();
  }

  // ─────────────────────────────────────────────────────────────
  // Render: Progress screen
  // ─────────────────────────────────────────────────────────────

  if (phase === "done") {
    return (
      <div className="flex flex-col">
        <Header title="Nahrát demo" />
        <div className="p-6 max-w-lg space-y-4">
          <Card>
            <CardContent className="py-10 text-center space-y-4">
              <CheckCircle className="mx-auto h-14 w-14 text-green-400" />
              <h3 className="text-lg font-semibold">Demo úspěšně zpracováno!</h3>
              <p className="text-sm text-muted-foreground">
                Analýza kol, ekonomika a kontrola mapy jsou připraveny.
              </p>
              <div className="flex gap-3 justify-center">
                <Button asChild>
                  <Link href={`/demo/${demoId}`}>Zobrazit analýzu</Link>
                </Button>
                <Button variant="outline" onClick={reset}>
                  Nahrát další
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (phase !== "idle" && phase !== "error") {
    const isUploading  = phase === "uploading";
    const isQueued     = phase === "queued";
    const isParsing    = phase === "parsing" || phase === "analyzing";
    const progressPct  = isUploading
      ? uploadPct
      : parseProgress?.progress ?? (isQueued ? 12 : 0);

    const stepLabel = isUploading
      ? (uploadPct < 100 ? "Nahrávání souboru…" : "Dokončování…")
      : isQueued
        ? "Čeká ve frontě…"
        : parseProgress?.message ?? "Zpracovávám…";

    const phaseLabel = isUploading
      ? "Nahrávání"
      : isQueued
        ? "Ve frontě"
        : phase === "parsing"
          ? "Parsování"
          : "Analýza";

    return (
      <div className="flex flex-col">
        <Header title="Nahrát demo" />
        <div className="p-6 max-w-lg space-y-4">
          <Card>
            <CardContent className="py-10 space-y-6">
              <div className="flex items-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-primary shrink-0" />
                <div>
                  <p className="font-semibold">{phaseLabel}</p>
                  <p className="text-sm text-muted-foreground">{stepLabel}</p>
                </div>
              </div>

              <ProgressBar
                pct={progressPct}
                label={phaseLabel}
                sublabel={stepLabel}
              />

              {/* Stavový průběh */}
              <div className="flex items-center gap-2 text-xs">
                {[
                  { key: "uploading",  label: "Nahrání"  },
                  { key: "queued",     label: "Fronta"   },
                  { key: "parsing",    label: "Parser"   },
                  { key: "analyzing",  label: "Analýza"  },
                  { key: "done",       label: "Hotovo"   },
                ].map((step, i, arr) => {
                  const phaseOrder = ["uploading", "queued", "parsing", "analyzing", "done"];
                  const currentIdx = phaseOrder.indexOf(phase);
                  const stepIdx    = phaseOrder.indexOf(step.key);
                  const isDone     = stepIdx < currentIdx;
                  const isCurrent  = stepIdx === currentIdx;

                  return (
                    <div key={step.key} className="flex items-center gap-1">
                      <span className={`
                        flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold
                        ${isDone    ? "bg-green-600 text-white"  : ""}
                        ${isCurrent ? "bg-primary text-primary-foreground" : ""}
                        ${!isDone && !isCurrent ? "bg-muted text-muted-foreground" : ""}
                      `}>
                        {isDone ? "✓" : i + 1}
                      </span>
                      <span className={isCurrent ? "font-medium" : "text-muted-foreground"}>
                        {step.label}
                      </span>
                      {i < arr.length - 1 && (
                        <span className="text-muted-foreground/40 mx-0.5">→</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // Render: Hlavní formulář
  // ─────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col">
      <Header
        title="Nahrát demo"
        description="Nahrajte CS2 demo nebo importujte z FACEIT · výhradně post-match analýza"
      />

      <div className="p-6 space-y-6 max-w-2xl">

        {/* Chyba */}
        {error && (
          <div className="flex items-start gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="flex-1">{error}</div>
            <button onClick={() => setError("")} className="shrink-0">
              <X className="h-4 w-4 opacity-60 hover:opacity-100" />
            </button>
          </div>
        )}

        {/* Tabs */}
        <Tabs defaultValue="upload">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="upload">
              <Upload className="mr-2 h-3.5 w-3.5" />
              Soubor
            </TabsTrigger>
            <TabsTrigger value="faceit">
              <ExternalLink className="mr-2 h-3.5 w-3.5" />
              FACEIT
            </TabsTrigger>
            <TabsTrigger value="url">
              <Link2 className="mr-2 h-3.5 w-3.5" />
              URL
            </TabsTrigger>
          </TabsList>

          {/* ── Tab: Upload souboru ─────────────────────────────── */}
          <TabsContent value="upload">
            <form onSubmit={handleFileUpload}>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Přímý upload .dem souboru</CardTitle>
                  <CardDescription>
                    CS2 .dem soubor (max {MAX_FILE_SIZE_MB} MB). Soubor je ihned zařazen ke zpracování.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">

                  {/* Dropzone */}
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`
                      relative flex flex-col items-center gap-3 rounded-lg border-2 border-dashed
                      p-8 text-center cursor-pointer transition-colors
                      ${dragOver
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/50 hover:bg-accent/20"
                      }
                    `}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".dem"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) validateAndSetFile(f);
                      }}
                    />

                    {file ? (
                      <div className="flex flex-col items-center gap-2">
                        <FileVideo className="h-10 w-10 text-primary" />
                        <div>
                          <p className="font-semibold text-sm">{file.name}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {formatBytes(file.size)}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="text-xs text-muted-foreground hover:text-destructive"
                          onClick={(e) => { e.stopPropagation(); setFile(null); }}
                        >
                          Odebrat
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <Upload className="h-10 w-10 text-muted-foreground/40" />
                        <div>
                          <p className="text-sm font-medium">
                            {dragOver ? "Pusťte soubor…" : "Přetáhněte .dem soubor sem"}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">nebo klikněte pro výběr</p>
                        </div>
                      </div>
                    )}
                  </div>

                  <MetadataFields
                    mapName={mapName}       setMapName={setMapName}
                    matchType={matchType}   setMatchType={setMatchType}
                  />

                </CardContent>
                <CardFooter>
                  <Button type="submit" className="w-full" disabled={!file}>
                    <Upload className="mr-2 h-4 w-4" />
                    Nahrát a analyzovat
                  </Button>
                </CardFooter>
              </Card>
            </form>
          </TabsContent>

          {/* ── Tab: FACEIT import ──────────────────────────────── */}
          <TabsContent value="faceit">
            <form onSubmit={handleFaceitImport}>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Import z FACEIT</CardTitle>
                  <CardDescription>
                    Vložte URL match roomu z FACEIT. Vyžaduje nastavený FACEIT API klíč.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">

                  <div className="space-y-2">
                    <Label>FACEIT match URL</Label>
                    <Input
                      type="url"
                      placeholder="https://www.faceit.com/en/cs2/room/abc123..."
                      value={faceitUrl}
                      onChange={(e) => setFaceitUrl(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Formát: faceit.com/en/cs2/room/{"{matchId}"}
                    </p>
                  </div>

                  <MetadataFields
                    mapName={faceitMap}     setMapName={setFaceitMap}
                    matchType={faceitType}  setMatchType={setFaceitType}
                  />

                  <div className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground space-y-1">
                    <p className="font-medium text-foreground/80">Co je potřeba:</p>
                    <p>1. FACEIT API klíč v <code className="bg-muted px-1 rounded">FACEIT_API_KEY</code> env proměnné</p>
                    <p>2. Zápas musí mít dostupné demo (obvykle do 30 minut po skončení)</p>
                    <p>3. Musí se jednat o CS2 zápas (ne CS:GO)</p>
                  </div>

                </CardContent>
                <CardFooter>
                  <Button type="submit" className="w-full" disabled={!faceitUrl.trim()}>
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Importovat z FACEIT
                  </Button>
                </CardFooter>
              </Card>
            </form>
          </TabsContent>

          {/* ── Tab: URL import ─────────────────────────────────── */}
          <TabsContent value="url">
            <form onSubmit={handleUrlImport}>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Import z URL</CardTitle>
                  <CardDescription>
                    Přímý odkaz na .dem soubor. Funguje s veřejně dostupnými demy.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">

                  <div className="space-y-2">
                    <Label>URL demo souboru</Label>
                    <Input
                      type="url"
                      placeholder="https://example.com/match.dem"
                      value={directUrl}
                      onChange={(e) => setDirectUrl(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      URL musí vést přímo ke stažení .dem souboru.
                    </p>
                  </div>

                  <MetadataFields
                    mapName={directMap}     setMapName={setDirectMap}
                    matchType={directType}  setMatchType={setDirectType}
                  />

                  <div className="rounded-md border border-yellow-600/30 bg-yellow-950/20 p-3 text-xs text-yellow-200/80">
                    <p className="font-medium mb-1">⚠️ Upozornění</p>
                    <p>
                      Stahujte pouze dema ze zdrojů, které vlastníte nebo máte oprávnění stáhnout.
                      RoundForge AI ukládá soubory výhradně pro analytické účely daného týmu.
                    </p>
                  </div>

                </CardContent>
                <CardFooter>
                  <Button type="submit" className="w-full" disabled={!directUrl.trim()}>
                    <Link2 className="mr-2 h-4 w-4" />
                    Importovat z URL
                  </Button>
                </CardFooter>
              </Card>
            </form>
          </TabsContent>
        </Tabs>

        {/* ── Poslední dema ──────────────────────────────────────── */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Poslední dema</CardTitle>
                <CardDescription>Stav zpracování nahraných dem</CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={fetchRecentDemos}
                className="text-muted-foreground"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {recentDemos.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground text-sm">
                <FileVideo className="mx-auto h-8 w-8 mb-2 opacity-30" />
                Zatím žádná dema
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentDemos.map((demo) => {
                  const badge = getStatusBadge(demo.status);
                  return (
                    <div
                      key={demo.id}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-accent/20 transition-colors"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {getMapLabel(demo.mapName)}
                          {demo.match && (
                            <span className="ml-2 text-muted-foreground font-normal text-xs">
                              {demo.match.teamCtName} {demo.match.scoreCt}:{demo.match.scoreT} {demo.match.teamTName}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{demo.filename}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {(demo.status === "QUEUED" || demo.status === "PARSING" || demo.status === "ANALYZING" || demo.status === "PROCESSING") && (
                          <Clock className="h-3.5 w-3.5 text-blue-400 animate-pulse" />
                        )}
                        <Badge variant={badge.variant} className="text-xs">
                          {badge.label}
                        </Badge>
                        {demo.status === "DONE" && (
                          <Button variant="ghost" size="sm" asChild className="h-7 px-2">
                            <Link href={`/demo/${demo.id}`}>Otevřít</Link>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
