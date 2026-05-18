import { notFound } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RoundTagBadge } from "@/components/rounds/round-tag-badge";
import { BarChart3, Map, FileText, ChevronRight, Bomb, Shield } from "lucide-react";
import { getMapDisplayName, getMatchTypeLabel, formatDateTime, formatDuration } from "@/lib/utils";

export async function generateMetadata({ params }: { params: { id: string } }) {
  const demo = await prisma.demo.findFirst({ where: { id: params.id, deletedAt: null } });
  return { title: demo ? `${getMapDisplayName(demo.mapName)} – Detail` : "Demo" };
}

export default async function DemoDetailPage({ params }: { params: { id: string } }) {
  const session = await getSession();

  const demo = await prisma.demo.findFirst({
    where: { id: params.id, deletedAt: null },
    include: {
      uploadedBy: { select: { name: true } },
      match: {
        include: {
          rounds: {
            select: {
              id: true, roundNumber: true, winnerSide: true, autoTag: true,
              durationSec: true, ctEconomy: true, tEconomy: true,
              bombPlanted: true, bombSite: true, bombDefused: true,
            },
            orderBy: { roundNumber: "asc" },
          },
        },
      },
      comments: {
        where: { deletedAt: null },
        include: { user: { select: { name: true, role: true } } },
        orderBy: { createdAt: "desc" },
        take: 5,
      },
    },
  });

  if (!demo || demo.status !== "DONE") notFound();
  const match = demo.match!;
  const rounds = match.rounds;

  const ctWins  = rounds.filter((r) => r.winnerSide === "ct").length;
  const tWins   = rounds.filter((r) => r.winnerSide === "t").length;
  const planted = rounds.filter((r) => r.bombPlanted).length;

  const navLinks = [
    { href: `/demo/${demo.id}/rounds`,     label: "Kola",         icon: ChevronRight },
    { href: `/demo/${demo.id}/economy`,    label: "Economy Twin", icon: BarChart3 },
    { href: `/demo/${demo.id}/mapcontrol`, label: "Kontrola mapy",icon: Map },
    { href: `/demo/${demo.id}/report`,     label: "Coach Report", icon: FileText },
  ];

  return (
    <div className="flex flex-col">
      <Header
        title={`${getMapDisplayName(match.mapName)} – ${match.teamCtName} vs ${match.teamTName}`}
        description={`${getMatchTypeLabel(demo.matchType)} · ${formatDateTime(demo.createdAt)}`}
        actions={
          <Button asChild size="sm">
            <Link href={`/demo/${demo.id}/report`}>
              <FileText className="mr-2 h-4 w-4" /> Coach Report
            </Link>
          </Button>
        }
      />

      <div className="p-6 space-y-6">
        {/* Výsledek */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-center sm:gap-8">
              <div className="text-center">
                <p className="text-sm text-muted-foreground">CT strana</p>
                <p className="text-3xl font-bold text-sky-400">{match.scoreCt}</p>
                <p className="text-sm font-medium">{match.teamCtName}</p>
              </div>
              <div className="text-center text-muted-foreground">
                <p className="text-2xl font-bold">:</p>
                <p className="text-xs">{rounds.length} kol</p>
              </div>
              <div className="text-center">
                <p className="text-sm text-muted-foreground">T strana</p>
                <p className="text-3xl font-bold text-orange-400">{match.scoreT}</p>
                <p className="text-sm font-medium">{match.teamTName}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Statistiky + navigace */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { label: "Win rate CT", value: `${Math.round((ctWins / rounds.length) * 100)}%`, color: "text-sky-400" },
            { label: "Win rate T",  value: `${Math.round((tWins  / rounds.length) * 100)}%`, color: "text-orange-400" },
            { label: "Bomba zasazena", value: `${planted}×`, color: "text-yellow-400" },
            { label: "Průměrná délka kola", value: `${Math.round(rounds.reduce((s, r) => s + r.durationSec, 0) / rounds.length)}s`, color: "text-foreground" },
          ].map(({ label, value, color }) => (
            <Card key={label}>
              <CardContent className="p-4 text-center">
                <p className={`text-2xl font-bold ${color}`}>{value}</p>
                <p className="text-xs text-muted-foreground mt-1">{label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Navigační karty */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {navLinks.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href}>
              <Card className="hover:border-primary/50 cursor-pointer transition-colors h-full">
                <CardContent className="flex flex-col items-center justify-center gap-2 p-4 text-center">
                  <Icon className="h-6 w-6 text-primary" />
                  <span className="text-sm font-medium">{label}</span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        {/* Timeline kol */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Přehled kol</CardTitle>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/demo/${demo.id}/rounds`}>Detailní přehled</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              {rounds.map((r) => (
                <Link key={r.id} href={`/demo/${demo.id}/rounds/${r.id}`}>
                  <div
                    title={`Kolo ${r.roundNumber} – ${r.autoTag ?? "–"}`}
                    className={`relative flex h-8 w-8 items-center justify-center rounded text-xs font-bold cursor-pointer transition-transform hover:scale-110 ${
                      r.winnerSide === "ct" ? "bg-sky-900 text-sky-200 border border-sky-700" : "bg-orange-900 text-orange-200 border border-orange-700"
                    }`}
                  >
                    {r.roundNumber}
                    {r.bombPlanted && (
                      <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-yellow-400" title="Bomba zasazena" />
                    )}
                  </div>
                </Link>
              ))}
            </div>
            <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-sky-900 border border-sky-700 inline-block" /> CT výhra
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-orange-900 border border-orange-700 inline-block" /> T výhra
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-yellow-400 inline-block" /> Bomba zasazena
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Komentáře kouče */}
        {demo.comments.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Komentáře kouče</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {demo.comments.map((c) => (
                <div key={c.id} className="rounded-md border border-border p-3 text-sm">
                  <p className="font-medium text-xs text-muted-foreground mb-1">
                    {c.user.name} · {c.user.role}
                  </p>
                  <p>{c.body}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
