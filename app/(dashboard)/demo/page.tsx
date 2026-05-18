import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Header } from "@/components/layout/header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileVideo, Upload, CheckCircle, Clock, AlertCircle } from "lucide-react";
import Link from "next/link";
import { getDemoStatusLabel, getMapDisplayName, getMatchTypeLabel, formatDateTime } from "@/lib/utils";

export const metadata = { title: "Dema" };

export default async function DemoListPage() {
  const session = await getSession();
  const team = await prisma.team.findFirst({
    where: { organizationId: session!.organizationId },
  });

  const demos = await prisma.demo.findMany({
    where: { teamId: team?.id, deletedAt: null },
    include: {
      uploadedBy: { select: { name: true } },
      match: { select: { scoreCt: true, scoreT: true, teamCtName: true, teamTName: true } },
      jobs: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
  });

  const statusVariant = (s: string) =>
    ({ DONE: "success", PROCESSING: "info", ERROR: "destructive", PENDING: "warning" }[s] as any ?? "muted");

  const StatusIcon = ({ status }: { status: string }) => ({
    DONE:       <CheckCircle className="h-4 w-4 text-green-400" />,
    PROCESSING: <Clock className="h-4 w-4 text-blue-400 animate-spin" />,
    ERROR:      <AlertCircle className="h-4 w-4 text-red-400" />,
    PENDING:    <Clock className="h-4 w-4 text-yellow-400" />,
  }[status] ?? <Clock className="h-4 w-4" />);

  return (
    <div className="flex flex-col">
      <Header
        title="Dema"
        description={`Celkem ${demos.length} dem`}
        actions={
          <Button asChild size="sm">
            <Link href="/demo/upload">
              <Upload className="mr-2 h-4 w-4" /> Nahrát demo
            </Link>
          </Button>
        }
      />
      <div className="p-6">
        {demos.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center">
              <FileVideo className="mx-auto h-12 w-12 text-muted-foreground/30 mb-4" />
              <p className="text-muted-foreground mb-4">Žádná dema zatím nebyla nahrána</p>
              <Button asChild>
                <Link href="/demo/upload">
                  <Upload className="mr-2 h-4 w-4" /> Nahrát první demo
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {demos.map((demo) => (
              <Card key={demo.id} className="hover:border-border/80 transition-colors">
                <CardContent className="flex items-center gap-4 p-4">
                  <StatusIcon status={demo.status} />
                  <div className="flex-1 min-w-0 grid grid-cols-1 gap-0.5 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <p className="font-semibold text-sm">{getMapDisplayName(demo.mapName)}</p>
                      <p className="text-xs text-muted-foreground">{getMatchTypeLabel(demo.matchType)}</p>
                    </div>
                    {demo.match ? (
                      <div>
                        <p className="text-sm">{demo.match.teamCtName} vs {demo.match.teamTName}</p>
                        <p className="text-xs text-muted-foreground font-mono">
                          {demo.match.scoreCt} : {demo.match.scoreT}
                        </p>
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">Čeká na zpracování</div>
                    )}
                    <div>
                      <p className="text-xs text-muted-foreground">{formatDateTime(demo.createdAt)}</p>
                      <p className="text-xs text-muted-foreground">Nahrál: {demo.uploadedBy.name}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={statusVariant(demo.status)}>
                        {getDemoStatusLabel(demo.status)}
                      </Badge>
                      {demo.jobs[0]?.progress != null && demo.status === "PROCESSING" && (
                        <span className="text-xs text-blue-400">{demo.jobs[0].progress}%</span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {demo.status === "DONE" && (
                      <>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/demo/${demo.id}`}>Detail</Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/demo/${demo.id}/report`}>Report</Link>
                        </Button>
                      </>
                    )}
                    {demo.status === "PENDING" && (
                      <form action={`/api/demos/${demo.id}/process`} method="POST">
                        <Button variant="secondary" size="sm" type="submit">
                          Spustit parsování
                        </Button>
                      </form>
                    )}
                    {demo.status === "ERROR" && (
                      <Button variant="destructive" size="sm" disabled>
                        Chyba
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
