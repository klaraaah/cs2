"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EconomyChart } from "@/components/economy/economy-chart";
import { Loader2, Download, AlertTriangle, CheckCircle, Info } from "lucide-react";
import type { ReportData } from "@/lib/report/report-generator";
import { analyzeEconomy } from "@/lib/economy/economy-module";

export default function ReportPage() {
  const params = useParams();
  const demoId = params.id as string;
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/demos/${demoId}/report`)
      .then((r) => r.json())
      .then((d) => setReport(d.report))
      .finally(() => setLoading(false));
  }, [demoId]);

  const priorityIcon = (p: string) => ({
    high:   <AlertTriangle className="h-4 w-4 text-red-400" />,
    medium: <Info className="h-4 w-4 text-yellow-400" />,
    low:    <CheckCircle className="h-4 w-4 text-green-400" />,
  }[p] ?? null);

  const priorityLabel = (p: string) => ({ high: "Vysoká", medium: "Střední", low: "Nízká" }[p] ?? p);

  const categoryLabel = (c: string) => ({
    economy: "Ekonomika", utility: "Utility", rotations: "Rotace",
    teamplay: "Teamplay", general: "Obecné",
  }[c] ?? c);

  function handlePrint() {
    window.print();
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        Generuji coach report…
      </div>
    );
  }

  if (!report) return <div className="p-6 text-muted-foreground">Report není k dispozici.</div>;

  const { meta, matchSummary, economySummary, roundAnalysis, keyMoments, coachNotes, mapControl, recommendations } = report;

  return (
    <div className="flex flex-col">
      <Header
        title="Coach Report"
        description={`${meta.mapDisplayName} · ${meta.teamName} vs ${meta.opponentName}`}
        actions={
          <Button size="sm" onClick={handlePrint} variant="outline">
            <Download className="mr-2 h-4 w-4" /> Tisknout / PDF
          </Button>
        }
      />

      <div className="p-6 space-y-6 max-w-4xl" id="report-content">
        {/* Titulní informace */}
        <Card className="border-primary/30">
          <CardContent className="p-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-center">
              <div>
                <p className="text-3xl font-bold text-sky-400">{matchSummary.scoreCt}</p>
                <p className="text-xs text-muted-foreground">CT skóre</p>
              </div>
              <div>
                <p className="text-3xl font-bold text-orange-400">{matchSummary.scoreT}</p>
                <p className="text-xs text-muted-foreground">T skóre</p>
              </div>
              <div>
                <p className="text-lg font-semibold">{meta.mapDisplayName}</p>
                <p className="text-xs text-muted-foreground">{meta.matchType}</p>
              </div>
              <div>
                <p className="text-sm font-medium">{meta.playedAt ?? "–"}</p>
                <p className="text-xs text-muted-foreground">Vygenerováno: {meta.generatedAt}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Souhrn zápasu */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Souhrn zápasu</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-sm">
              <div><span className="text-muted-foreground">Celkem kol: </span><strong>{matchSummary.totalRounds}</strong></div>
              <div><span className="text-muted-foreground">CT win rate: </span><strong className="text-sky-400">{Math.round(matchSummary.ctWinRate * 100)}%</strong></div>
              <div><span className="text-muted-foreground">T win rate: </span><strong className="text-orange-400">{Math.round(matchSummary.tWinRate * 100)}%</strong></div>
              <div><span className="text-muted-foreground">Prům. délka kola: </span><strong>{matchSummary.averageRoundDuration}s</strong></div>
              <div><span className="text-muted-foreground">Plant rate: </span><strong>{Math.round(matchSummary.bombPlantRate * 100)}%</strong></div>
              <div><span className="text-muted-foreground">Defuse rate: </span><strong>{Math.round(matchSummary.bombDefuseRate * 100)}%</strong></div>
            </div>
          </CardContent>
        </Card>

        {/* Economy Twin chart */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Economy Twin</CardTitle>
            <CardDescription>Průběh ekonomiky – CT avg ${economySummary.ctAvgEquip.toLocaleString()} · T avg ${economySummary.tAvgEquip.toLocaleString()}</CardDescription>
          </CardHeader>
          <CardContent>
            <EconomyChart
              rounds={economySummary.chartData.map((d, i) => ({
                roundNumber: d.kolo,
                ctEconomy: d["CT Ekonomika"],
                tEconomy: d["T Ekonomika"],
                ctBuyType: "full_buy" as any,
                tBuyType: "full_buy" as any,
                ctCash: d["CT Ekonomika"],
                tCash: d["T Ekonomika"],
                ctRiskScore: 0,
                tRiskScore: 0,
                ctRecommendation: "",
                tRecommendation: "",
                winnerSide: "ct",
              }))}
            />
            {economySummary.criticalLosses.length > 0 && (
              <p className="mt-2 text-xs text-red-400">
                ⚠️ Kritické prohry full-buy: kola {economySummary.criticalLosses.join(", ")}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Tagy kol */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Distribuce tagů kol</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {roundAnalysis.tagDistribution.map((t) => (
                <div key={t.tag} className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs">
                  <span className="h-2 w-2 rounded-full inline-block" style={{ backgroundColor: t.color }} />
                  <span>{t.label}</span>
                  <span className="font-bold">{t.count}×</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Problematická kola */}
        {roundAnalysis.problematicRounds.length > 0 && (
          <Card className="border-yellow-700/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-yellow-300">Situační problémy</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {roundAnalysis.problematicRounds.map((r) => (
                  <div key={r.roundNumber} className="flex items-start gap-3 rounded-md bg-yellow-950/20 p-3 text-sm">
                    <span className="font-mono text-muted-foreground w-16 shrink-0">Kolo {r.roundNumber}</span>
                    <p>{r.detail}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Klíčové momenty */}
        {keyMoments.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Klíčové momenty</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {keyMoments.map((m, i) => (
                <div key={i} className={`flex items-start gap-3 rounded-md p-3 text-sm ${m.impact === "positive" ? "bg-green-950/20" : "bg-red-950/20"}`}>
                  <span>{m.impact === "positive" ? "✅" : "⚠️"}</span>
                  <p>{m.description}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Doporučení */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Doporučení kouče</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {recommendations.map((r, i) => (
              <div key={i} className="flex items-start gap-3 rounded-md border border-border p-3 text-sm">
                {priorityIcon(r.priority)}
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium">{r.title}</span>
                    <Badge variant="outline" className="text-xs">{categoryLabel(r.category)}</Badge>
                    <Badge variant={r.priority === "high" ? "destructive" : "muted"} className="text-xs">
                      {priorityLabel(r.priority)}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">{r.description}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Komentáře kouče */}
        {coachNotes.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Poznámky kouče</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {coachNotes.map((note, i) => (
                <p key={i} className="text-sm border-l-2 border-primary pl-3 text-muted-foreground">
                  {note}
                </p>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Patička */}
        <p className="text-xs text-muted-foreground text-center">
          Vygenerováno pomocí RoundForge AI · {meta.generatedAt} ·
          Výhradně post-match analýza. Žádné live coaching, žádné cheaty.
        </p>
      </div>
    </div>
  );
}
