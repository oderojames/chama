import { useParams } from "wouter";
import { useGetChama, useGetChamaSummary, getGetChamaSummaryQueryKey } from "@workspace/api-client-react";
import Layout from "@/components/layout";
import ChamaNav from "@/components/chama-nav";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate, formatRelative } from "@/lib/utils";
import { Users, TrendingUp, Clock, CheckCircle2, AlertCircle } from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  active: "bg-green-100 text-green-800 border-green-200",
  paused: "bg-yellow-100 text-yellow-800 border-yellow-200",
  completed: "bg-blue-100 text-blue-800 border-blue-200",
  draft: "bg-gray-100 text-gray-700 border-gray-200",
};

export default function ChamaDetailPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const { data: chama, isLoading } = useGetChama(parseInt(chamaId));
  const { data: summary } = useGetChamaSummary(parseInt(chamaId));

  if (isLoading) return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      </div>
    </Layout>
  );

  if (!chama) return <Layout><div className="text-center py-12 text-muted-foreground">Chama not found</div></Layout>;

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold">{chama.name}</h1>
              <Badge variant="outline" className={STATUS_COLORS[chama.status] ?? ""}>{chama.status}</Badge>
            </div>
            <p className="text-muted-foreground text-sm mt-1">{chama.description}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {chama.frequency} contributions · {formatCurrency(chama.contributionAmount, chama.currency)} per cycle
              {chama.startDate ? ` · Started ${formatDate(chama.startDate)}` : ""}
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-border">
          <ChamaNav chamaId={chamaId} />
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-5">
              <div className="flex flex-col gap-1">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center mb-2">
                  <TrendingUp className="w-4 h-4 text-primary" />
                </div>
                <p className="text-xl font-bold">{formatCurrency(summary?.totalCollected ?? 0, chama.currency)}</p>
                <p className="text-xs text-muted-foreground">Total collected</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <div className="flex flex-col gap-1">
                <div className="w-8 h-8 rounded-lg bg-chart-2/10 flex items-center justify-center mb-2">
                  <Users className="w-4 h-4 text-chart-2" />
                </div>
                <p className="text-xl font-bold">{summary?.activeMemberCount ?? chama.memberCount}</p>
                <p className="text-xs text-muted-foreground">Active members</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <div className="flex flex-col gap-1">
                <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center mb-2">
                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                </div>
                <p className="text-xl font-bold">{summary?.paidCount ?? 0}</p>
                <p className="text-xs text-muted-foreground">Paid this cycle</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <div className="flex flex-col gap-1">
                <div className="w-8 h-8 rounded-lg bg-yellow-100 flex items-center justify-center mb-2">
                  <AlertCircle className="w-4 h-4 text-yellow-600" />
                </div>
                <p className="text-xl font-bold">{summary?.pendingCount ?? 0}</p>
                <p className="text-xs text-muted-foreground">Pending</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Info + Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-sm font-semibold">Cycle Information</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Current cycle</span>
                <span className="font-medium">Cycle {chama.currentCycle}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Members</span>
                <span className="font-medium">{chama.memberCount} / {chama.maxMembers}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Next due</span>
                <span className="font-medium">{formatDate(summary?.nextContributionDate)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Frequency</span>
                <span className="font-medium capitalize">{chama.frequency}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm font-semibold">Recent Activity</CardTitle></CardHeader>
            <CardContent>
              {!summary?.recentActivity?.length ? (
                <p className="text-sm text-muted-foreground">No recent activity</p>
              ) : (
                <div className="space-y-3">
                  {summary.recentActivity.map((a: any) => (
                    <div key={a.id} className="flex items-start gap-3">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm">{a.description}</p>
                        <p className="text-xs text-muted-foreground">{formatRelative(a.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}
