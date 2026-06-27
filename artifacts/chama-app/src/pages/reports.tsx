import { useParams, Link } from "wouter";
import {
  useGetChamaReport, useGetContributionsTrend, useGetMemberStandings,
  useGetChama,
} from "@workspace/api-client-react";
import Layout from "@/components/layout";
import ChamaNav from "@/components/chama-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/utils";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { TrendingUp, Users, Award, Target } from "lucide-react";

export default function ReportsPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const id = parseInt(chamaId);
  const { data: chama } = useGetChama(id);
  const { data: report, isLoading } = useGetChamaReport(id);
  const { data: trend } = useGetContributionsTrend(id);
  const { data: standings } = useGetMemberStandings(id);

  const currency = chama?.currency ?? "KES";

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Link href={`/chamas/${chamaId}`} className="hover:text-foreground">{chama?.name ?? "Chama"}</Link>
            <span>/</span><span>Reports</span>
          </div>
          <h1 className="text-xl font-bold">Financial Reports</h1>
        </div>
        <div className="border-b border-border"><ChamaNav chamaId={chamaId} /></div>

        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[1,2,3,4].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
          </div>
        ) : report ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Card><CardContent className="pt-4">
                <TrendingUp className="w-5 h-5 text-primary mb-2" />
                <p className="text-xl font-bold">{formatCurrency(report.totalCollected, currency)}</p>
                <p className="text-xs text-muted-foreground">Total collected</p>
              </CardContent></Card>
              <Card><CardContent className="pt-4">
                <Award className="w-5 h-5 text-chart-2 mb-2" />
                <p className="text-xl font-bold">{formatCurrency(report.totalDisbursed, currency)}</p>
                <p className="text-xs text-muted-foreground">Disbursed</p>
              </CardContent></Card>
              <Card><CardContent className="pt-4">
                <Target className="w-5 h-5 text-chart-3 mb-2" />
                <p className="text-xl font-bold">{Math.round((report.collectionRate ?? 0) * 100)}%</p>
                <p className="text-xs text-muted-foreground">Collection rate</p>
              </CardContent></Card>
              <Card><CardContent className="pt-4">
                <Users className="w-5 h-5 text-chart-4 mb-2" />
                <p className="text-xl font-bold">{report.completedCycles}</p>
                <p className="text-xs text-muted-foreground">Completed cycles</p>
              </CardContent></Card>
            </div>

            {trend && trend.length > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-sm">Contributions by Cycle</CardTitle></CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={trend} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${v/1000}k`} />
                      <Tooltip formatter={(v: number) => formatCurrency(v, currency)} />
                      <Bar dataKey="amount" fill="hsl(var(--chart-1))" radius={[3,3,0,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}

            {standings && standings.length > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-sm">Member Standings</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <div className="divide-y divide-border">
                    {standings.sort((a: any, b: any) => b.totalContributed - a.totalContributed).map((s: any, i: number) => (
                      <div key={s.memberId} className="flex items-center gap-4 px-5 py-3">
                        <span className="text-sm font-bold text-muted-foreground w-5">#{i+1}</span>
                        <div className="flex-1">
                          <p className="text-sm font-medium">{s.firstName} {s.lastName}</p>
                          <p className="text-xs text-muted-foreground">{Math.round((s.onTimeRate ?? 0) * 100)}% on-time rate · {s.missedCount} missed</p>
                        </div>
                        <p className="text-sm font-semibold">{formatCurrency(s.totalContributed, currency)}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        ) : null}
      </div>
    </Layout>
  );
}
