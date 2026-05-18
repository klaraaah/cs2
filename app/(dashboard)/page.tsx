import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileVideo, Upload, TrendingUp, CheckCircle, Clock, AlertCircle, Users } from "lucide-react";
import Link from "next/link";
import { getDemoStatusLabel, getMapDisplayName, formatDateTime } from "@/lib/utils";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const session = await getSession();

  const team = await prisma.team.findFirst({
    where: { organizationId: session!.organizationId },
    include: { players: true },
  });

  const demos = await prisma.demo.findMany({
    where: { teamId: team?.id, deletedAt: null },
    include: {
      match: { select: { scoreCt: true, scoreT: true, teamCtName: true, teamTName: true } },
      jobs: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  const ACTIVE_STATUSES = ["UPLOADED", "QUEUED", "PARSING", "ANALYZING", "PENDING", "PROCESSING"];

  const stats = {
    total:      demos.length,
    done:       demos.filter((d) => d.status === "DONE").length,
    processing: demos.filter((d) => ACTIVE_STATUSES.includes(d.status)).length,
    errors:     demos.filter((d) => d.status === "ERROR").length,
  };

  const statusColor = (s: string) => ({
    DONE:       "success",
    UPLOADED:   "info",
    QUEUED:     "info",
    PARSING:    "info",
    ANALYZING:  "info",
    PROCESSING: "info",
    ERROR:      "destructive",
    PENDING:    "warning",
  }[s] as any ?? "muted");

  const statusIcon = (s: string) => {
    if (s === "DONE")  return <CheckCircle className="h-4 w-4 text-green-400" />;
    if (s === "ERROR") return <AlertCircle className="h-4 w-4 text-red-400" />;
    if (ACTIVE_STATUSES.includes(s)) return <Clock className="h-4 w-4 text-blue-400 animate-pulse" />;
    return null;
  };

  return (
    <div className="flex flex-col">
      <Header
        title={`Vítej, ${session?.name?.split(" ")[0]} 👋`}
        description="Přehled analýz a aktivity týmu"
        actions={
          <Button asChild size="sm">
            <Link href="/demo/upload">
              <Upload className="mr-2 h-4 w-4" /> Nahrát demo
            </Link>
          </Button>
        }
      />

      <div className="p-6 space-y-6">
        {/* Stat karty */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: "Celkem dem",     value: stats.total,      icon: FileVideo,    color: "text-primary" },
            { label: "Zpracováno",     value: stats.done,       icon: CheckCircle,  color: "text-green-400" },
            { label: "Zpracovává se",  value: stats.processing, icon: Clock,        color: "text-blue-400" },
            { label: "Hráči v týmu",   value: team?.players.length ?? 0, icon: Users, color: "text-violet-400" },
          ].map(({ label, value, icon: Icon, color }) => (
            <Card key={label}>
              <CardContent className="flex items-center gap-3 p-4">
                <Icon className={`h-8 w-8 ${color}`} />
                <div>
                  <p className="text-2xl font-bold">{value}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Posledních 5 dem */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Poslední dema</CardTitle>
                <CardDescription>Přehled posledních nahraných dem</CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/demo">Všechna dema</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {demos.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <FileVideo className="mx-auto h-10 w-10 mb-3 opacity-30" />
                <p>Zatím žádná dema</p>
                <Button asChild className="mt-4" size="sm">
                  <Link href="/demo/upload">Nahrát první demo</Link>
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {demos.map((demo) => (
                  <div key={demo.id} className="flex items-center gap-4 px-6 py-3 hover:bg-accent/30 transition-colors">
                    <div className="flex items-center gap-1.5">
                      {statusIcon(demo.status)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">
                        {getMapDisplayName(demo.mapName)}
                        {demo.match && (
                          <span className="ml-2 text-muted-foreground font-normal text-xs">
                            {demo.match.teamCtName} {demo.match.scoreCt}:{demo.match.scoreT} {demo.match.teamTName}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(demo.createdAt)}</p>
                    </div>
                    <Badge variant={statusColor(demo.status)} className="shrink-0">
                      {getDemoStatusLabel(demo.status)}
                    </Badge>
                    {demo.status === "DONE" && (
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/demo/${demo.id}`}>Zobrazit</Link>
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick actions */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            { href: "/demo/upload", icon: Upload,    label: "Nahrát nové demo",   desc: "Nahraj .dem soubor a spusť analýzu"   },
            { href: "/team",        icon: Users,     label: "Spravovat tým",      desc: "Hráči, role a nastavení organizace"   },
            { href: "/opponents",   icon: TrendingUp, label: "Příprava na soupeře", desc: "Analyzuj hru soupeřů před zápasem"  },
          ].map(({ href, icon: Icon, label, desc }) => (
            <Link key={href} href={href}>
              <Card className="hover:border-primary/50 transition-colors cursor-pointer h-full">
                <CardContent className="flex items-start gap-3 p-4">
                  <Icon className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-sm">{label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
