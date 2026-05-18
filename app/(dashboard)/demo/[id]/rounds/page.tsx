import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Header } from "@/components/layout/header";
import { Card, CardContent } from "@/components/ui/card";
import { RoundTagBadge } from "@/components/rounds/round-tag-badge";
import { formatDuration, getMapDisplayName } from "@/lib/utils";
import { ChevronRight } from "lucide-react";

export const metadata = { title: "Přehled kol" };

export default async function RoundsPage({ params }: { params: { id: string } }) {
  const match = await prisma.match.findFirst({
    where: { demoId: params.id },
    include: {
      rounds: {
        include: {
          players: { select: { side: true, kills: true, deaths: true, damage: true, survived: true } },
          _count: { select: { killEvents: true } },
        },
        orderBy: { roundNumber: "asc" },
      },
    },
  });

  if (!match) notFound();

  const situationalTags = [
    "LOST_5V3","LATE_ROTATION","FAILED_RETAKE",
    "NO_TRADE","LOW_UTILITY_USAGE","OPENING_DEATH_UNTRADED",
  ];

  return (
    <div className="flex flex-col">
      <Header
        title="Přehled kol"
        description={`${getMapDisplayName(match.mapName)} · ${match.teamCtName} vs ${match.teamTName} · ${match.rounds.length} kol`}
      />
      <div className="p-6">
        {/* Souhrn situačních tagů */}
        <div className="mb-4 flex flex-wrap gap-2 text-xs text-muted-foreground">
          <span>Situační problémy:</span>
          {situationalTags.map((tag) => {
            const count = match.rounds.filter((r) => r.autoTag === tag).length;
            if (!count) return null;
            return (
              <span key={tag} className="flex items-center gap-1">
                <RoundTagBadge tag={tag} />
                <span>×{count}</span>
              </span>
            );
          })}
        </div>

        {/* Tabulka kol */}
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="px-4 py-3 text-left w-12">#</th>
                    <th className="px-4 py-3 text-left">Vítěz</th>
                    <th className="px-4 py-3 text-left">Tag</th>
                    <th className="px-4 py-3 text-right">CT Ekono.</th>
                    <th className="px-4 py-3 text-right">T Ekono.</th>
                    <th className="px-4 py-3 text-right">Délka</th>
                    <th className="px-4 py-3 text-center">Bomba</th>
                    <th className="px-4 py-3 text-right">Kills</th>
                    <th className="px-4 py-3 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {match.rounds.map((r) => {
                    const isProblematic = situationalTags.includes(r.autoTag ?? "");
                    const totalKills = r._count.killEvents;
                    return (
                      <tr
                        key={r.id}
                        className={`hover:bg-accent/20 transition-colors ${isProblematic ? "bg-red-950/20" : ""}`}
                      >
                        <td className="px-4 py-2.5 font-mono text-muted-foreground">{r.roundNumber}</td>
                        <td className="px-4 py-2.5">
                          <span className={r.winnerSide === "ct" ? "text-sky-400 font-medium" : "text-orange-400 font-medium"}>
                            {r.winnerSide.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <RoundTagBadge tag={r.autoTag} />
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs">
                          ${r.ctEconomy.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs">
                          ${r.tEconomy.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-muted-foreground">
                          {formatDuration(r.durationSec)}
                        </td>
                        <td className="px-4 py-2.5 text-center text-xs">
                          {r.bombPlanted ? (
                            <span className={`${r.bombDefused ? "text-green-400" : "text-yellow-400"}`}>
                              {r.bombSite}{r.bombDefused ? " ✓" : " 💥"}
                            </span>
                          ) : "–"}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-muted-foreground">{totalKills}</td>
                        <td className="px-4 py-2.5">
                          <Link href={`/demo/${params.id}/rounds/${r.id}`} className="text-muted-foreground hover:text-foreground">
                            <ChevronRight className="h-4 w-4" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
