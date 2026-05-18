import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RoundTagBadge } from "@/components/rounds/round-tag-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/utils";
import { Crosshair, Shield, Skull, Zap, ArrowLeft } from "lucide-react";

export const metadata = { title: "Detail kola" };

function SideLabel({ side }: { side: string }) {
  return side === "ct"
    ? <Badge className="bg-sky-900 text-sky-200 border border-sky-700 text-xs">CT</Badge>
    : <Badge className="bg-orange-900 text-orange-200 border border-orange-700 text-xs">T</Badge>;
}

export default async function RoundDetailPage({
  params,
}: {
  params: { id: string; roundId: string };
}) {
  const round = await prisma.round.findUnique({
    where: { id: params.roundId },
    include: {
      players: { orderBy: [{ side: "asc" }, { kills: "desc" }] },
      killEvents: { orderBy: { tick: "asc" } },
      comments: {
        where: { deletedAt: null },
        include: { user: { select: { name: true } } },
      },
      match: { select: { mapName: true, teamCtName: true, teamTName: true, demoId: true } },
    },
  });

  if (!round) notFound();

  const ctPlayers = round.players.filter((p) => p.side === "ct");
  const tPlayers  = round.players.filter((p) => p.side === "t");

  const PlayerRow = ({ p }: { p: typeof round.players[number] }) => (
    <tr className={`border-b border-border/50 text-sm ${!p.survived ? "opacity-60" : ""}`}>
      <td className="px-3 py-2 font-medium">
        <span className={p.survived ? "text-foreground" : "line-through text-muted-foreground"}>
          {p.playerName}
        </span>
      </td>
      <td className="px-3 py-2 text-xs text-muted-foreground">{p.weaponPrimary ?? "–"}</td>
      <td className="px-3 py-2 text-center font-mono text-xs">{p.kills}</td>
      <td className="px-3 py-2 text-center font-mono text-xs">{p.deaths}</td>
      <td className="px-3 py-2 text-center font-mono text-xs">{p.assists}</td>
      <td className="px-3 py-2 text-center font-mono text-xs">{p.damage}</td>
      <td className="px-3 py-2 text-right font-mono text-xs">${p.cashSpent.toLocaleString()}</td>
    </tr>
  );

  return (
    <div className="flex flex-col">
      <Header
        title={`Kolo ${round.roundNumber} – ${round.winnerSide.toUpperCase()} výhra`}
        description={`${round.match.mapName.replace("de_", "").toUpperCase()} · ${formatDuration(round.durationSec)}`}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href={`/demo/${params.id}/rounds`}>
              <ArrowLeft className="mr-2 h-4 w-4" /> Zpět na kola
            </Link>
          </Button>
        }
      />

      <div className="p-6 space-y-4">
        {/* Info kola */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card><CardContent className="p-4 text-center">
            <RoundTagBadge tag={round.autoTag} className="text-sm" />
            <p className="text-xs text-muted-foreground mt-1">Auto-tag</p>
          </CardContent></Card>
          <Card><CardContent className="p-4 text-center">
            <p className="text-xl font-bold text-sky-400">${round.ctEconomy.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">CT ekonomika</p>
          </CardContent></Card>
          <Card><CardContent className="p-4 text-center">
            <p className="text-xl font-bold text-orange-400">${round.tEconomy.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">T ekonomika</p>
          </CardContent></Card>
          <Card><CardContent className="p-4 text-center">
            <p className="text-xl font-bold">
              {round.bombPlanted
                ? <span className="text-yellow-400">{round.bombSite} {round.bombDefused ? "✓ deaktivováno" : "💥 výbuch"}</span>
                : <span className="text-muted-foreground">–</span>
              }
            </p>
            <p className="text-xs text-muted-foreground">Bomba</p>
          </CardContent></Card>
        </div>

        {/* Detail tagu */}
        {round.tagDetail && (
          <Card className="border-yellow-700/40 bg-yellow-950/20">
            <CardContent className="flex items-start gap-2 p-4 text-sm">
              <Zap className="h-4 w-4 text-yellow-400 mt-0.5 shrink-0" />
              <p>{round.tagDetail}</p>
            </CardContent>
          </Card>
        )}

        {/* CT hráči */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Shield className="h-4 w-4 text-sky-400" />
              CT strana – {round.match.teamCtName}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-muted-foreground border-b border-border">
                  <th className="px-3 py-2 text-left">Hráč</th>
                  <th className="px-3 py-2 text-left">Zbraň</th>
                  <th className="px-3 py-2 text-center">K</th>
                  <th className="px-3 py-2 text-center">D</th>
                  <th className="px-3 py-2 text-center">A</th>
                  <th className="px-3 py-2 text-center">DMG</th>
                  <th className="px-3 py-2 text-right">Utratil</th>
                </tr>
              </thead>
              <tbody>
                {ctPlayers.map((p) => <PlayerRow key={p.id} p={p} />)}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* T hráči */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Crosshair className="h-4 w-4 text-orange-400" />
              T strana – {round.match.teamTName}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-muted-foreground border-b border-border">
                  <th className="px-3 py-2 text-left">Hráč</th>
                  <th className="px-3 py-2 text-left">Zbraň</th>
                  <th className="px-3 py-2 text-center">K</th>
                  <th className="px-3 py-2 text-center">D</th>
                  <th className="px-3 py-2 text-center">A</th>
                  <th className="px-3 py-2 text-center">DMG</th>
                  <th className="px-3 py-2 text-right">Utratil</th>
                </tr>
              </thead>
              <tbody>
                {tPlayers.map((p) => <PlayerRow key={p.id} p={p} />)}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Kill feed */}
        {round.killEvents.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Skull className="h-4 w-4" /> Kill feed ({round.killEvents.length} kills)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border/50">
                {round.killEvents.map((k, i) => (
                  <div key={k.id} className="flex items-center gap-3 px-4 py-2 text-xs">
                    <span className="text-muted-foreground font-mono w-10">{k.timeSec.toFixed(1)}s</span>
                    <span className="font-mono text-muted-foreground">{k.attackerSteamId?.slice(-4) ?? "?"}</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="font-mono">{k.victimSteamId.slice(-4)}</span>
                    <span className="text-muted-foreground">[{k.weapon}]</span>
                    {k.headshot && <Badge variant="destructive" className="text-xs px-1 py-0">HS</Badge>}
                    {k.wallbang && <Badge variant="outline" className="text-xs px-1 py-0">WB</Badge>}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Poznámka kouče */}
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground mb-2">Poznámka kouče</p>
            {round.notes ? (
              <p className="text-sm">{round.notes}</p>
            ) : (
              <p className="text-sm text-muted-foreground italic">Žádná poznámka k tomuto kolu.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
