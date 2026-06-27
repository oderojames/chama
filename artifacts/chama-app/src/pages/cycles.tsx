import { useState } from "react";
import { useParams, Link } from "wouter";
import { useListCycles, useCreateCycle, useGetChama, getListCyclesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import ChamaNav from "@/components/chama-nav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Plus, Calendar } from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  upcoming: "bg-gray-100 text-gray-700",
  active: "bg-green-100 text-green-800",
  completed: "bg-blue-100 text-blue-800",
};

export default function CyclesPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const qc = useQueryClient();
  const { data: chama } = useGetChama(parseInt(chamaId));
  const { data: cycles, isLoading } = useListCycles(parseInt(chamaId));
  const createCycle = useCreateCycle();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ startDate: "", endDate: "" });

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    createCycle.mutate({ chamaId: parseInt(chamaId), data: form }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListCyclesQueryKey(parseInt(chamaId)) });
        setOpen(false);
        setForm({ startDate: "", endDate: "" });
      },
    });
  }

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Link href={`/chamas/${chamaId}`} className="hover:text-foreground">{chama?.name ?? "Chama"}</Link>
            <span>/</span><span>Cycles</span>
          </div>
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">Cycles</h1>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button><Plus className="w-4 h-4 mr-2" />New Cycle</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Create New Cycle</DialogTitle></DialogHeader>
                <form onSubmit={handleCreate} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Start date</Label>
                    <Input type="date" value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label>End date</Label>
                    <Input type="date" value={form.endDate} onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} required />
                  </div>
                  <DialogFooter>
                    <Button type="submit" disabled={createCycle.isPending}>{createCycle.isPending ? "Creating..." : "Create Cycle"}</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
        <div className="border-b border-border"><ChamaNav chamaId={chamaId} /></div>

        {isLoading ? (
          <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
        ) : !cycles?.length ? (
          <Card className="border-dashed"><CardContent className="py-10 text-center">
            <Calendar className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No cycles created yet</p>
          </CardContent></Card>
        ) : (
          <div className="space-y-3">
            {cycles.map(cycle => {
              const pct = cycle.targetAmount > 0 ? Math.min(100, (cycle.collectedAmount / cycle.targetAmount) * 100) : 0;
              return (
                <Card key={cycle.id}>
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold">Cycle {cycle.cycleNumber}</p>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[cycle.status]}`}>{cycle.status}</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">{formatDate(cycle.startDate)} — {formatDate(cycle.endDate)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-sm">{formatCurrency(cycle.collectedAmount, chama?.currency ?? "KES")}</p>
                        <p className="text-xs text-muted-foreground">of {formatCurrency(cycle.targetAmount, chama?.currency ?? "KES")}</p>
                      </div>
                    </div>
                    <Progress value={pct} className="h-1.5" />
                    <p className="text-xs text-muted-foreground mt-1">{Math.round(pct)}% collected</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
