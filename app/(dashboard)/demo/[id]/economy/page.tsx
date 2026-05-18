import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { EconomyChart } from "@/components/economy/economy-chart";
import { analyzeEconomy, BUY_TYPE_LABELS, BUY_TYPE_COLORS } from "@/lib/economy/economy-module";
import { getMapDisplayName } from "@/lib/utils";

export const metadata = { title: "Economy Twin" };

export default async function EconomyPage({ params }: { params: { id: string } }) {
  const match = await prisma.match.findFirst({
    where: { demoId: params.id },
    include: {
      rounds: {
        select: {
          roundNumber: true, ctEconomy: true, tEconomy: true,
          ctCash: true, tCash: true, winnerSide: true, autoTag: true,
        },
        orderBy: { roundNumber: "asc" },
      },
    },
  });

  if (!match) notFound();

  const { rounds: analyzed, summary } = analyzeEconomy(match.rounds);

  const SummaryCard = ({ label, value, sub }: { label: string; value: string | number; sub?: string }) => (
    <Card>
      <CardContent className="p-4 text-center">
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
        {sub && <p className="text-xs text-muted-foreground/60 mt-0.5">{sub}</p>}
      </CardContent>
    </Card>
  );

  return (
    <div className="flex flex-col">
      <Header
        title="Economy Twin"
        description={`${getMapDisplayName(match.mapName)} · ${match.teamCtName} vs ${match.teamTName}`}
      />
      <div className="p-6 space-y-6">

        {/* Statistiky */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SummaryCard label="Průměrná CT ekonomika" value={`$${summary.ctAvgEquipmentValue.toLocaleString()}`} />
          <SummaryCard label="Průměrná T ekonomika"  value={`$${summary.tAvgEquipmentValue.toLocaleString()}`} />
          <SummaryCard
            label="CT eko win rate"
            value={summary.ctEcoWinRate > 0 ? `${Math.round(summary.ctEcoWinRate * 100)}%` : "–"}
            sub={`${summary.ctTotalEcoRounds} eko kol`}
          />
          <SummaryCard
            label="T eko win rate"
            value={summary.tEcoWinRate > 0 ? `${Math.round(summary.tEcoWinRate * 100)}%` : "–"}
            sub={`${summary.tTotalEcoRounds} eko kol`}
          />
        </div>

        {/* Graf */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Průběh ekonomiky</CardTitle>
            <CardDescription>Celková hodnota vybavení ($) per kolo · tečky = výhry</CardDescription>
          </CardHeader>
          <CardContent>
            <EconomyChart rounds={analyzed} ctName={match.teamCtName} tName={match.teamTName} />
          </CardContent>
        </Card>

        {/* Legenda nákupů */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Typy nákupů po kolech</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="px-2 py-2 text-left w-12">Kolo</th>
                    <th className="px-2 py-2 text-left">CT nákup</th>
                    <th className="px-2 py-2 text-right">CT $</th>
                    <th className="px-2 py-2 text-left">T nákup</th>
                    <th className="px-2 py-2 text-right">T $</th>
                    <th className="px-2 py-2 text-center">Vítěz</th>
                    <th className="px-2 py-2 text-right">CT Risk</th>
                    <th className="px-2 py-2 text-left w-48">Doporučení</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {analyzed.map((r) => (
                    <tr key={r.roundNumber} className={`hover:bg-accent/20 ${summary.criticalLossRounds.includes(r.roundNumber) ? "bg-red-950/20" : ""}`}>
                      <td className="px-2 py-2 font-mono text-muted-foreground">{r.roundNumber}</td>
                      <td className="px-2 py-2">
                        <span style={{ color: BUY_TYPE_COLORS[r.ctBuyType] }}>
                          {BUY_TYPE_LABELS[r.ctBuyType]}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right font-mono">${r.ctEconomy.toLocaleString()}</td>
                      <td className="px-2 py-2">
                        <span style={{ color: BUY_TYPE_COLORS[r.tBuyType] }}>
                          {BUY_TYPE_LABELS[r.tBuyType]}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right font-mono">${r.tEconomy.toLocaleString()}</td>
                      <td className="px-2 py-2 text-center">
                        <span className={r.winnerSide === "ct" ? "text-sky-400" : "text-orange-400"}>
                          {r.winnerSide.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right">
                        <span className={r.ctRiskScore > 50 ? "text-red-400" : r.ctRiskScore > 30 ? "text-yellow-400" : "text-green-400"}>
                          {r.ctRiskScore}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-muted-foreground max-w-[12rem] truncate" title={r.ctRecommendation}>
                        {r.ctRecommendation.slice(0, 60)}{r.ctRecommendation.length > 60 ? "…" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Kritická kola */}
        {summary.criticalLossRounds.length > 0 && (
          <Card className="border-red-800/40 bg-red-950/10">
            <CardContent className="p-4">
              <p className="text-sm font-medium text-red-300 mb-1">⚠️ Kritické prohry full-buy kol</p>
              <p className="text-xs text-muted-foreground">
                Kola: {summary.criticalLossRounds.join(", ")} — tým prohrál kola s plnou ekonomikou.
                Doporučujeme analyzovat utility setup a inicializaci útoku v těchto kolech.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
