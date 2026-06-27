import { useState } from "react";
import { useParams } from "wouter";
import {
  useListMembers, useGetChama, useAddMember, useUpdateMember, useRemoveMember,
  getListMembersQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import ChamaNav from "@/components/chama-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, UserCheck, UserX, Users, UserPlus, X, Copy, Check } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Link } from "wouter";

const ROLE_COLORS: Record<string, string> = {
  creator: "bg-primary/10 text-primary border-primary/20",
  admin: "bg-blue-100 text-blue-800 border-blue-200",
  member: "bg-gray-100 text-gray-700 border-gray-200",
};

const STATUS_COLORS: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  suspended: "bg-red-100 text-red-800",
  left: "bg-gray-100 text-gray-600",
};

function InviteCodeCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardContent className="py-4 px-5">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs font-semibold text-primary uppercase tracking-wide mb-0.5">Invite Code</p>
            <p className="text-sm text-muted-foreground">Share this code with people you want to invite</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xl font-bold tracking-widest text-foreground bg-background border rounded-lg px-4 py-1.5">
              {code}
            </span>
            <Button size="sm" variant="outline" onClick={handleCopy} className="shrink-0">
              {copied ? <><Check className="w-3.5 h-3.5 mr-1.5 text-green-600" />Copied!</> : <><Copy className="w-3.5 h-3.5 mr-1.5" />Copy</>}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function MembersPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const qc = useQueryClient();
  const { data: chama } = useGetChama(parseInt(chamaId));
  const { data: members, isLoading } = useListMembers(parseInt(chamaId));
  const addMember = useAddMember();
  const updateMember = useUpdateMember();
  const removeMember = useRemoveMember();

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "" });
  const [formError, setFormError] = useState("");

  function invalidate() { qc.invalidateQueries({ queryKey: getListMembersQueryKey(parseInt(chamaId)) }); }

  function update(k: string) {
    return (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value }));
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    addMember.mutate({
      chamaId: parseInt(chamaId),
      data: { firstName: form.firstName, lastName: form.lastName, email: form.email },
    }, {
      onSuccess: () => {
        invalidate();
        setForm({ firstName: "", lastName: "", email: "" });
        setShowForm(false);
      },
      onError: (err: any) => setFormError(err?.data?.error ?? "Failed to add member"),
    });
  }

  function handleSuspend(memberId: number) {
    updateMember.mutate({ chamaId: parseInt(chamaId), memberId, data: { status: "suspended" as any } }, { onSuccess: invalidate });
  }
  function handleActivate(memberId: number) {
    updateMember.mutate({ chamaId: parseInt(chamaId), memberId, data: { status: "active" as any } }, { onSuccess: invalidate });
  }
  function handleRemove(memberId: number) {
    if (!confirm("Remove this member from the chama?")) return;
    removeMember.mutate({ chamaId: parseInt(chamaId), memberId }, { onSuccess: invalidate });
  }

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Link href={`/chamas/${chamaId}`} className="hover:text-foreground">{chama?.name ?? "Chama"}</Link>
            <span>/</span><span>Members</span>
          </div>
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">Members {members?.length ? `(${members.length})` : ""}</h1>
            <Button size="sm" onClick={() => { setShowForm(v => !v); setFormError(""); }}>
              {showForm
                ? <><X className="w-4 h-4 mr-1.5" />Cancel</>
                : <><UserPlus className="w-4 h-4 mr-1.5" />Add Member</>}
            </Button>
          </div>
        </div>

        <div className="border-b border-border"><ChamaNav chamaId={chamaId} /></div>

        {/* Invite Code */}
        {chama?.inviteCode && <InviteCodeCard code={chama.inviteCode} />}

        {/* Add Member Form */}
        {showForm && (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="pt-5">
              <h2 className="font-semibold text-sm mb-4">Add a new member</h2>
              <form onSubmit={handleAdd} className="space-y-4">
                {formError && (
                  <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive">
                    {formError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="firstName">First Name</Label>
                    <Input id="firstName" value={form.firstName} onChange={update("firstName")} placeholder="Jane" required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lastName">Last Name</Label>
                    <Input id="lastName" value={form.lastName} onChange={update("lastName")} placeholder="Wanjiku" required />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email Address</Label>
                  <Input id="email" type="email" value={form.email} onChange={update("email")} placeholder="jane@example.com" required />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={addMember.isPending} className="flex-1">
                    {addMember.isPending ? "Adding..." : "Add Member"}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Members List */}
        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map(i => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
        ) : !members?.length ? (
          <Card className="border-dashed">
            <CardContent className="py-14 text-center">
              <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="font-medium text-sm mb-1">No members yet</p>
              <p className="text-muted-foreground text-sm">Click "Add Member" to get started</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {members.map(member => (
              <Card key={member.id}>
                <CardContent className="py-3 px-4">
                  <div className="flex items-center gap-4">
                    <span className="text-xs text-muted-foreground w-6 text-center font-mono">#{member.position}</span>
                    <Avatar className="w-9 h-9 shrink-0">
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
                        {member.user
                          ? `${member.user.firstName[0]}${member.user.lastName[0]}`.toUpperCase()
                          : "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-sm">
                          {member.user ? `${member.user.firstName} ${member.user.lastName}` : "Unknown"}
                        </p>
                        <Badge variant="outline" className={`text-xs ${ROLE_COLORS[member.role]}`}>
                          {member.role}
                        </Badge>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[member.status]}`}>
                          {member.status}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {member.user?.email} · Joined {formatDate(member.joinedAt)}
                      </p>
                    </div>
                    <div className="text-right hidden sm:block shrink-0">
                      <p className="text-sm font-semibold">
                        {formatCurrency(member.totalContributed ?? 0, chama?.currency ?? "KES")}
                      </p>
                      <p className="text-xs text-muted-foreground">contributed</p>
                    </div>
                    {member.role !== "admin" && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="w-8 h-8 shrink-0">
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {member.status === "active"
                            ? <DropdownMenuItem onClick={() => handleSuspend(member.id)}>
                                <UserX className="w-4 h-4 mr-2" />Suspend
                              </DropdownMenuItem>
                            : <DropdownMenuItem onClick={() => handleActivate(member.id)}>
                                <UserCheck className="w-4 h-4 mr-2" />Activate
                              </DropdownMenuItem>}
                          <DropdownMenuItem className="text-destructive" onClick={() => handleRemove(member.id)}>
                            Remove
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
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
