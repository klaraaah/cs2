import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getRoleLabel } from "@/lib/utils";
import { Users, User, MapPin } from "lucide-react";

export const metadata = { title: "Tým" };

export default async function TeamPage() {
  const session = await getSession();

  const team = await prisma.team.findFirst({
    where: { organizationId: session!.organizationId },
    include: {
      players: { orderBy: { name: "asc" } },
      organization: {
        include: {
          users: {
            where: { deletedAt: null },
            orderBy: { name: "asc" },
          },
        },
      },
    },
  });

  if (!team) return <div className="p-6 text-muted-foreground">Tým nenalezen.</div>;

  const roleColor = (role: string): "default" | "secondary" | "outline" | "destructive" => {
    const map: Record<string, any> = {
      OWNER: "default",
      COACH: "default",
      ANALYST: "secondary",
      IGL: "secondary",
      PLAYER: "outline",
      VIEWER: "muted",
    };
    return map[role] ?? "outline";
  };

  return (
    <div className="flex flex-col">
      <Header
        title={team.name}
        description={`Organizace: ${team.organization.name} · ${team.players.length} hráčů · ${team.organization.users.length} členů`}
      />
      <div className="p-6 space-y-6">

        {/* Mappool */}
        {team.mapPool.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" /> Map Pool
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {team.mapPool.map((m) => (
                  <Badge key={m} variant="secondary">
                    {m.replace("de_", "").replace(/^\w/, (c) => c.toUpperCase())}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Hráči */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" /> Soupiska hráčů ({team.players.length})
            </CardTitle>
            <CardDescription>Hráči týmu {team.name} s jejich CS2 profilem</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {team.players.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">Žádní hráči v soupiském.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="px-4 py-3 text-left">Nick</th>
                    <th className="px-4 py-3 text-left">Jméno</th>
                    <th className="px-4 py-3 text-left">Pozice</th>
                    <th className="px-4 py-3 text-left">Steam ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {team.players.map((p) => (
                    <tr key={p.id} className="hover:bg-accent/20">
                      <td className="px-4 py-3 font-medium">{p.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{p.realName ?? "–"}</td>
                      <td className="px-4 py-3">
                        {p.role ? (
                          <Badge variant="secondary">{p.role}</Badge>
                        ) : <span className="text-muted-foreground">–</span>}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{p.steamId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* Členové organizace */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-4 w-4 text-primary" /> Členové organizace ({team.organization.users.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="px-4 py-3 text-left">Jméno</th>
                  <th className="px-4 py-3 text-left">Email</th>
                  <th className="px-4 py-3 text-left">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {team.organization.users.map((u) => (
                  <tr key={u.id} className="hover:bg-accent/20">
                    <td className="px-4 py-3 font-medium">
                      {u.name}
                      {u.id === session?.id && (
                        <Badge variant="outline" className="ml-2 text-xs">Vy</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                    <td className="px-4 py-3">
                      <Badge variant={roleColor(u.role)}>{getRoleLabel(u.role)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
