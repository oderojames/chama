import { Link } from "wouter";
import { useListChamas, useGetMe } from "@workspace/api-client-react";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Users, TrendingUp, Calendar, ArrowRight } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

const STATUS_COLORS: Record<string, string> = {
  active: "bg-green-100 text-green-800 border-green-200",
  paused: "bg-yellow-100 text-yellow-800 border-yellow-200",
  completed: "bg-blue-100 text-blue-800 border-blue-200",
  draft: "bg-gray-100 text-gray-700 border-gray-200",
};

export default function DashboardPage() {
  const { data: me } = useGetMe();
  const { data: chamas, isLoading } = useListChamas();

  return (
    <Layout>
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Welcome back{me ? `, ${me.firstName}` : ""}
            </h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              {chamas ? `You are part of ${chamas.length} savings group${chamas.length !== 1 ? "s" : ""}` : "Manage your savings groups"}
            </p>
          </div>
          <Button asChild>
            <Link href="/chamas/new"><Plus className="w-4 h-4 mr-2" />New Chama</Link>
          </Button>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{chamas?.length ?? "-"}</p>
                  <p className="text-xs text-muted-foreground">Total Chamas</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-chart-2/10 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5 text-chart-2" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{chamas?.filter(c => c.status === "active").length ?? "-"}</p>
                  <p className="text-xs text-muted-foreground">Active Groups</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-chart-3/10 flex items-center justify-center">
                  <Calendar className="w-5 h-5 text-chart-3" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {chamas ? chamas.reduce((s, c) => s + (c.memberCount ?? 0), 0) : "-"}
                  </p>
                  <p className="text-xs text-muted-foreground">Total Members</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Chama list */}
        <div>
          <h2 className="text-base font-semibold mb-3 text-foreground">Your Chamas</h2>
          {isLoading ? (
            <div className="space-y-3">
              {[1,2,3].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
            </div>
          ) : !chamas?.length ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center">
                <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <p className="font-medium text-foreground">No chamas yet</p>
                <p className="text-sm text-muted-foreground mt-1">Create your first savings group or accept an invitation</p>
                <Button asChild className="mt-4">
                  <Link href="/chamas/new"><Plus className="w-4 h-4 mr-2" />Create Chama</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3">
              {chamas.map(chama => (
                <Link key={chama.id} href={`/chamas/${chama.id}`}>
                  <Card className="hover:shadow-md transition-shadow cursor-pointer">
                    <CardContent className="py-4 px-5">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                            <span className="text-primary font-bold text-sm">{chama.name[0]}</span>
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-semibold text-foreground truncate">{chama.name}</p>
                              <Badge variant="outline" className={`text-xs ${STATUS_COLORS[chama.status] ?? ""}`}>
                                {chama.status}
                              </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground mt-0.5 line-clamp-1">{chama.description}</p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right hidden sm:block">
                          <p className="font-semibold text-foreground">{formatCurrency(chama.contributionAmount, chama.currency)}</p>
                          <p className="text-xs text-muted-foreground">{chama.frequency} · {chama.memberCount}/{chama.maxMembers} members</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
