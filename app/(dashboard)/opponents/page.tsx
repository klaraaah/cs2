import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Header } from "@/components/layout/header";
import { Card, CardContent } from "@/components/ui/card";
import { Target } from "lucide-react";

export const metadata = { title: "Soupeři" };

export default async function OpponentsPage() {
  const session = await getSession();
  const team = await prisma.team.findFirst({
    where: { organizationId: session!.organizationId },
  });

  const opponents = await prisma.opponent.findMany({
    where: { teamId: team?.id ?? "" },
    include: { demos: { include: { demo: { select: { mapName: true, createdAt: true } } } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="flex flex-col">
      <Header title="Soupeři" description="Příprava na nadcházející soupeře" />
      <div className="p-6">
        {opponents.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Target className="mx-auto h-10 w-10 text-muted-foreground/30 mb-3" />
              <p className="text-muted-foreground">Zatím žádní soupeři.</p>
              <p className="text-xs text-muted-foreground mt-1">
                Přidejte soupeře přes API nebo po nahrání dem.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {opponents.map((opp) => (
              <Card key={opp.id}>
                <CardContent className="flex items-start gap-4 p-4">
                  <Target className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold">{opp.name}</p>
                    {opp.notes && (
                      <p className="text-sm text-muted-foreground mt-1">{opp.notes}</p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">
                      {opp.demos.length} dem k analýze
                    </p>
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
