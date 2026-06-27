import { useEffect, useState } from "react";
import { useParams, Link } from "wouter";
import {
  useGetChamaSettings, useUpdateChamaSettings, useGetChama,
  useUpdateChama, getGetChamaSettingsQueryKey, getGetChamaQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import ChamaNav from "@/components/chama-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";

export default function ChamaSettingsPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const id = parseInt(chamaId);
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: chama } = useGetChama(id);
  const { data: settings, isLoading } = useGetChamaSettings(id);
  const updateSettings = useUpdateChamaSettings();
  const updateChama = useUpdateChama();

  const [chamaForm, setChamaForm] = useState({ name: "", description: "", status: "active" });
  const [settForm, setSettForm] = useState({
    allowLatePayments: true, latePenaltyAmount: 0,
    autoReminders: true, reminderDaysBefore: 3, allowEarlyPayment: true,
    paystackPublicKey: "",
  });

  useEffect(() => {
    if (chama) setChamaForm({ name: chama.name, description: chama.description, status: chama.status });
  }, [chama]);

  useEffect(() => {
    if (settings) setSettForm({
      allowLatePayments: settings.allowLatePayments, latePenaltyAmount: settings.latePenaltyAmount,
      autoReminders: settings.autoReminders, reminderDaysBefore: settings.reminderDaysBefore,
      allowEarlyPayment: settings.allowEarlyPayment, paystackPublicKey: settings.paystackPublicKey ?? "",
    });
  }, [settings]);

  function handleSaveChama(e: React.FormEvent) {
    e.preventDefault();
    updateChama.mutate({ chamaId: id, data: chamaForm as any }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetChamaQueryKey(id) });
        toast({ title: "Chama updated" });
      },
    });
  }

  function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    updateSettings.mutate({ chamaId: id, data: settForm as any }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetChamaSettingsQueryKey(id) });
        toast({ title: "Settings saved" });
      },
    });
  }

  return (
    <Layout>
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Link href={`/chamas/${chamaId}`} className="hover:text-foreground">{chama?.name ?? "Chama"}</Link>
            <span>/</span><span>Settings</span>
          </div>
          <h1 className="text-xl font-bold">Settings</h1>
        </div>
        <div className="border-b border-border"><ChamaNav chamaId={chamaId} /></div>

        {isLoading ? <Skeleton className="h-48 rounded-xl" /> : (
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Chama Details</CardTitle></CardHeader>
              <form onSubmit={handleSaveChama}>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Name</Label>
                    <Input value={chamaForm.name} onChange={e => setChamaForm(f => ({ ...f, name: e.target.value }))} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Input value={chamaForm.description} onChange={e => setChamaForm(f => ({ ...f, description: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Status</Label>
                    <Select value={chamaForm.status} onValueChange={v => setChamaForm(f => ({ ...f, status: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="paused">Paused</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="submit" disabled={updateChama.isPending}>{updateChama.isPending ? "Saving..." : "Save Changes"}</Button>
                </CardContent>
              </form>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-sm">Payment Settings</CardTitle></CardHeader>
              <form onSubmit={handleSaveSettings}>
                <CardContent className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">Allow late payments</p>
                      <p className="text-xs text-muted-foreground">Members can pay after the due date</p>
                    </div>
                    <Switch checked={settForm.allowLatePayments} onCheckedChange={v => setSettForm(f => ({ ...f, allowLatePayments: v }))} />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">Allow early payment</p>
                      <p className="text-xs text-muted-foreground">Members can pay before the due date</p>
                    </div>
                    <Switch checked={settForm.allowEarlyPayment} onCheckedChange={v => setSettForm(f => ({ ...f, allowEarlyPayment: v }))} />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">Auto reminders</p>
                      <p className="text-xs text-muted-foreground">Send reminders before due dates</p>
                    </div>
                    <Switch checked={settForm.autoReminders} onCheckedChange={v => setSettForm(f => ({ ...f, autoReminders: v }))} />
                  </div>
                  {settForm.autoReminders && (
                    <div className="space-y-1.5">
                      <Label>Remind days before due date</Label>
                      <Input type="number" min={1} max={14} value={settForm.reminderDaysBefore} onChange={e => setSettForm(f => ({ ...f, reminderDaysBefore: parseInt(e.target.value) }))} />
                    </div>
                  )}
                  <Separator />
                  <div className="space-y-1.5">
                    <Label>Paystack Public Key (optional)</Label>
                    <Input value={settForm.paystackPublicKey} onChange={e => setSettForm(f => ({ ...f, paystackPublicKey: e.target.value }))} placeholder="pk_test_..." />
                    <p className="text-xs text-muted-foreground">Used for payment processing in this chama</p>
                  </div>
                  <Button type="submit" disabled={updateSettings.isPending}>{updateSettings.isPending ? "Saving..." : "Save Settings"}</Button>
                </CardContent>
              </form>
            </Card>
          </div>
        )}
      </div>
    </Layout>
  );
}
