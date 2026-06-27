import { useState } from "react";
import { useParams, Link } from "wouter";
import { useListInvitations, useCreateInvitation, useRevokeInvitation, useGetChama, getListInvitationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import ChamaNav from "@/components/chama-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { formatDate } from "@/lib/utils";
import { Plus, Mail, Copy, Trash2 } from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  accepted: "bg-green-100 text-green-800",
  revoked: "bg-red-100 text-red-800",
  expired: "bg-gray-100 text-gray-600",
};

export default function InvitationsPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const qc = useQueryClient();
  const { data: chama } = useGetChama(parseInt(chamaId));
  const { data: invitations, isLoading } = useListInvitations(parseInt(chamaId));
  const createInvitation = useCreateInvitation();
  const revokeInvitation = useRevokeInvitation();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  function invalidate() { qc.invalidateQueries({ queryKey: getListInvitationsQueryKey(parseInt(chamaId)) }); }

  function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    createInvitation.mutate({ chamaId: parseInt(chamaId), data: { email } }, {
      onSuccess: () => { invalidate(); setOpen(false); setEmail(""); },
    });
  }

  function handleRevoke(token: string) {
    revokeInvitation.mutate({ token }, { onSuccess: invalidate });
  }

  function copyLink(token: string) {
    const url = `${window.location.origin}${import.meta.env.BASE_URL}invitations/${token}/accept`;
    navigator.clipboard.writeText(url).then(() => { setCopied(token); setTimeout(() => setCopied(null), 2000); });
  }

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Link href={`/chamas/${chamaId}`} className="hover:text-foreground">{chama?.name ?? "Chama"}</Link>
            <span>/</span><span>Invitations</span>
          </div>
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">Invitations</h1>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button><Plus className="w-4 h-4 mr-2" />Invite Member</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Invite to Chama</DialogTitle></DialogHeader>
                <form onSubmit={handleInvite} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Email address</Label>
                    <Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="person@example.com" required autoFocus />
                  </div>
                  <DialogFooter>
                    <Button type="submit" disabled={createInvitation.isPending}>{createInvitation.isPending ? "Sending..." : "Send Invitation"}</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
        <div className="border-b border-border"><ChamaNav chamaId={chamaId} /></div>

        {isLoading ? (
          <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
        ) : !invitations?.length ? (
          <Card className="border-dashed"><CardContent className="py-10 text-center">
            <Mail className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No invitations sent yet</p>
          </CardContent></Card>
        ) : (
          <div className="space-y-2">
            {invitations.map(inv => (
              <Card key={inv.id}>
                <CardContent className="py-3 px-4">
                  <div className="flex items-center gap-4">
                    <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{inv.email}</p>
                      <p className="text-xs text-muted-foreground">Sent {formatDate(inv.createdAt)} · Expires {formatDate(inv.expiresAt)}</p>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${STATUS_COLORS[inv.status]}`}>{inv.status}</span>
                    {inv.status === "pending" && (
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="w-7 h-7" onClick={() => copyLink(inv.token)} title="Copy invite link">
                          <Copy className="w-3.5 h-3.5" />
                        </Button>
                        {copied === inv.token && <span className="text-xs text-green-600">Copied!</span>}
                        <Button variant="ghost" size="icon" className="w-7 h-7 text-destructive hover:text-destructive" onClick={() => handleRevoke(inv.token)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
