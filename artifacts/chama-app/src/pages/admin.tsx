import { useGetAdminStats, useAdminListChamas, useAdminListUsers } from "@workspace/api-client-react";
import Layout from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Users, TrendingUp, Building2, Activity } from "lucide-react";

export default function AdminPage() {
  const { data: stats, isLoading: statsLoading } = useGetAdminStats();
  const { data: chamas } = useAdminListChamas();
  const { data: users } = useAdminListUsers();

  return (
    <Layout>
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          <p className="text-sm text-muted-foreground">Platform-wide statistics and management</p>
        </div>

        {statsLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[1,2,3,4,5,6].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
          </div>
        ) : stats ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <Card><CardContent className="pt-5">
              <Building2 className="w-5 h-5 text-primary mb-2" />
              <p className="text-2xl font-bold">{stats.totalChamas}</p>
              <p className="text-xs text-muted-foreground">Total Chamas</p>
            </CardContent></Card>
            <Card><CardContent className="pt-5">
              <Activity className="w-5 h-5 text-green-600 mb-2" />
              <p className="text-2xl font-bold">{stats.activeChamas}</p>
              <p className="text-xs text-muted-foreground">Active Chamas</p>
            </CardContent></Card>
            <Card><CardContent className="pt-5">
              <Users className="w-5 h-5 text-chart-3 mb-2" />
              <p className="text-2xl font-bold">{stats.totalUsers}</p>
              <p className="text-xs text-muted-foreground">Registered Users</p>
            </CardContent></Card>
            <Card><CardContent className="pt-5">
              <Users className="w-5 h-5 text-chart-4 mb-2" />
              <p className="text-2xl font-bold">{stats.activeMemberships}</p>
              <p className="text-xs text-muted-foreground">Active Memberships</p>
            </CardContent></Card>
            <Card><CardContent className="pt-5">
              <TrendingUp className="w-5 h-5 text-chart-2 mb-2" />
              <p className="text-2xl font-bold">{formatCurrency(stats.totalContributions)}</p>
              <p className="text-xs text-muted-foreground">Total Contributions</p>
            </CardContent></Card>
            <Card><CardContent className="pt-5">
              <TrendingUp className="w-5 h-5 text-primary mb-2" />
              <p className="text-2xl font-bold">{formatCurrency(stats.totalDisbursed)}</p>
              <p className="text-xs text-muted-foreground">Total Disbursed</p>
            </CardContent></Card>
          </div>
        ) : null}

        <Tabs defaultValue="chamas">
          <TabsList>
            <TabsTrigger value="chamas">Chamas</TabsTrigger>
            <TabsTrigger value="users">Users</TabsTrigger>
          </TabsList>

          <TabsContent value="chamas" className="mt-4">
            {!chamas ? <Skeleton className="h-48 rounded-xl" /> : (
              <Card>
                <CardContent className="p-0">
                  <div className="divide-y divide-border">
                    {chamas.map((c: any) => (
                      <div key={c.id} className="flex items-center gap-4 px-5 py-3">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                          <span className="text-primary text-xs font-bold">{c.name[0]}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{c.name}</p>
                          <p className="text-xs text-muted-foreground">{c.frequency} · {formatCurrency(c.contributionAmount, c.currency)}</p>
                        </div>
                        <Badge variant="outline" className="text-xs capitalize shrink-0">{c.status}</Badge>
                        <span className="text-xs text-muted-foreground shrink-0">{formatDate(c.createdAt)}</span>
                      </div>
                    ))}
                    {chamas.length === 0 && <div className="px-5 py-8 text-center text-sm text-muted-foreground">No chamas yet</div>}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="users" className="mt-4">
            {!users ? <Skeleton className="h-48 rounded-xl" /> : (
              <Card>
                <CardContent className="p-0">
                  <div className="divide-y divide-border">
                    {users.map((u: any) => (
                      <div key={u.id} className="flex items-center gap-4 px-5 py-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                          <span className="text-primary text-xs font-bold">{u.firstName[0]}{u.lastName[0]}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium">{u.firstName} {u.lastName}</p>
                          <p className="text-xs text-muted-foreground">{u.email} · {u.phone}</p>
                        </div>
                        <Badge variant="outline" className="text-xs capitalize shrink-0">{u.role}</Badge>
                        <span className="text-xs text-muted-foreground shrink-0">{formatDate(u.createdAt)}</span>
                      </div>
                    ))}
                    {users.length === 0 && <div className="px-5 py-8 text-center text-sm text-muted-foreground">No users yet</div>}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </Layout>
  );
}
