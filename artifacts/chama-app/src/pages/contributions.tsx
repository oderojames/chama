import { useParams } from "wouter";
import { useGetChamaContributions, useInitiateContribution, useGetChama, getGetChamaContributionsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import ChamaNav from "@/components/chama-nav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/utils";
import { CreditCard, CheckCircle2, Clock, XCircle } from "lucide-react";
import { Link } from "wouter";

const STATUS_COLORS: Record<string, string> = {
  paid: "bg-green-100 text-green-800 border-green-200",
  pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
  failed: "bg-red-100 text-red-800 border-red-200",
  refunded: "bg-gray-100 text-gray-700 border-gray-200",
};

const STATUS_ICONS: Record<string, React.ElementType> = {
  paid: CheckCircle2, pending: Clock, failed: XCircle, refunded: CreditCard,
};

export default function ContributionsPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const qc = useQueryClient();
  const { data: chama } = useGetChama(parseInt(chamaId));
  const { data: contributions, isLoading } = useGetChamaContributions(parseInt(chamaId));
  const initiate = useInitiateContribution();

  function handlePay() {
    const callbackUrl = `${window.location.origin}${import.meta.env.BASE_URL}chamas/${chamaId}/contributions`;
    initiate.mutate({ chamaId: parseInt(chamaId), data: { cycleId: 1, callbackUrl } }, {
      onSuccess: (data) => { window.location.href = data.authorizationUrl; },
      onError: (err: any) => alert(err?.data?.error ?? "Payment failed"),
    });
  }

  const paid = contributions?.filter(c => c.status === "paid").length ?? 0;
  const pending = contributions?.filter(c => c.status === "pending").length ?? 0;

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Link href={`/chamas/${chamaId}`} className="hover:text-foreground">{chama?.name ?? "Chama"}</Link>
            <span>/</span><span>Contributions</span>
          </div>
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">Contributions</h1>
            <Button onClick={handlePay} disabled={initiate.isPending}>
              <CreditCard className="w-4 h-4 mr-2" />
              {initiate.isPending ? "Processing..." : "Pay Contribution"}
            </Button>
          </div>
        </div>
        <div className="border-b border-border"><ChamaNav chamaId={chamaId} /></div>

        <div className="grid grid-cols-3 gap-4">
          <Card><CardContent className="pt-4">
            <p className="text-2xl font-bold text-green-700">{paid}</p>
            <p className="text-xs text-muted-foreground">Paid</p>
          </CardContent></Card>
          <Card><CardContent className="pt-4">
            <p className="text-2xl font-bold text-yellow-700">{pending}</p>
            <p className="text-xs text-muted-foreground">Pending</p>
          </CardContent></Card>
          <Card><CardContent className="pt-4">
            <p className="text-2xl font-bold">{contributions?.length ?? 0}</p>
            <p className="text-xs text-muted-foreground">Total</p>
          </CardContent></Card>
        </div>

        {isLoading ? (
          <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
        ) : !contributions?.length ? (
          <Card className="border-dashed"><CardContent className="py-10 text-center">
            <CreditCard className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No contributions recorded yet</p>
          </CardContent></Card>
        ) : (
          <Card>
            <CardHeader><CardTitle className="text-sm">Contribution History</CardTitle></CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {contributions.map(c => {
                  const Icon = STATUS_ICONS[c.status] ?? CreditCard;
                  return (
                    <div key={c.id} className="flex items-center gap-4 px-5 py-3">
                      <Icon className={`w-4 h-4 shrink-0 ${c.status === "paid" ? "text-green-600" : c.status === "pending" ? "text-yellow-600" : "text-red-600"}`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{c.member?.user ? `${c.member.user.firstName} ${c.member.user.lastName}` : "Unknown"}</p>
                        <p className="text-xs text-muted-foreground">Cycle {c.cycleId} · {formatDate(c.paidAt ?? c.createdAt)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold">{formatCurrency(c.amount, c.currency)}</p>
                        <Badge variant="outline" className={`text-xs ${STATUS_COLORS[c.status]}`}>{c.status}</Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
}
