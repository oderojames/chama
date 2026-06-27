import { useState } from "react";
import { useLocation } from "wouter";
import { useCreateChama, getListChamasQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft } from "lucide-react";
import { Link } from "wouter";

export default function ChamaNewPage() {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const createChama = useCreateChama();
  const [form, setForm] = useState({
    name: "", description: "", contributionAmount: "", frequency: "monthly",
    currency: "KES", maxMembers: "12", startDate: "",
  });
  const [error, setError] = useState("");

  function update(k: string) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [k]: e.target.value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    createChama.mutate({
      data: {
        name: form.name, description: form.description,
        contributionAmount: parseFloat(form.contributionAmount),
        frequency: form.frequency as any, currency: form.currency,
        maxMembers: parseInt(form.maxMembers), startDate: form.startDate || undefined,
      }
    }, {
      onSuccess: (chama) => {
        qc.invalidateQueries({ queryKey: getListChamasQueryKey() });
        navigate(`/chamas/${chama.id}`);
      },
      onError: (err: any) => setError(err?.data?.error ?? "Failed to create chama"),
    });
  }

  return (
    <Layout>
      <div className="max-w-xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/dashboard"><ArrowLeft className="w-4 h-4" /></Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold">Create New Chama</h1>
            <p className="text-sm text-muted-foreground">Set up your savings group</p>
          </div>
        </div>

        <Card>
          <form onSubmit={handleSubmit}>
            <CardContent className="pt-6 space-y-5">
              {error && <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive">{error}</div>}

              <div className="space-y-1.5">
                <Label htmlFor="name">Chama name</Label>
                <Input id="name" value={form.name} onChange={update("name")} placeholder="e.g. Nairobi Women's Group" required />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" value={form.description} onChange={update("description")} placeholder="What is this chama about?" rows={3} />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="amount">Contribution amount</Label>
                  <Input id="amount" type="number" min="1" step="any" value={form.contributionAmount} onChange={update("contributionAmount")} placeholder="e.g. 5000" required />
                </div>
                <div className="space-y-1.5">
                  <Label>Currency</Label>
                  <Select value={form.currency} onValueChange={v => setForm(f => ({ ...f, currency: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="KES">KES</SelectItem>
                      <SelectItem value="UGX">UGX</SelectItem>
                      <SelectItem value="TZS">TZS</SelectItem>
                      <SelectItem value="USD">USD</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Frequency</Label>
                  <Select value={form.frequency} onValueChange={v => setForm(f => ({ ...f, frequency: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="biweekly">Bi-weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="maxMembers">Max members</Label>
                  <Input id="maxMembers" type="number" min="2" max="100" value={form.maxMembers} onChange={update("maxMembers")} required />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="startDate">Start date (optional)</Label>
                <Input id="startDate" type="date" value={form.startDate} onChange={update("startDate")} />
              </div>

              <Button type="submit" className="w-full" disabled={createChama.isPending}>
                {createChama.isPending ? "Creating..." : "Create Chama"}
              </Button>
            </CardContent>
          </form>
        </Card>
      </div>
    </Layout>
  );
}
