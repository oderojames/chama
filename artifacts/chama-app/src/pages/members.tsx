import { useState, useEffect } from "react";
import { useParams } from "wouter";
import {
  useListMembers, useGetChama, useAddMember, useUpdateMember, useRemoveMember,
  useReorderMembers, getListMembersQueryKey, useGetMe, type Member,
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, UserCheck, UserX, Users, UserPlus, X, Copy, Check, Shuffle, Save, GripVertical, Trophy } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";

const ROLE_COLORS: Record<string, string> = {
  creator:   "bg-primary/10 text-primary border-primary/20",
  admin:     "bg-blue-100 text-blue-800 border-blue-200",
  treasurer: "bg-amber-100 text-amber-800 border-amber-200",
  member:    "bg-gray-100 text-gray-700 border-gray-200",
};

const STATUS_COLORS: Record<string, string> = {
  active:    "bg-green-100 text-green-800",
  suspended: "bg-red-100 text-red-800",
  left:      "bg-gray-100 text-gray-600",
};

type Role = "creator" | "admin" | "treasurer" | "member";

function canManageMembers(role: Role | null) {
  return role === "creator" || role === "admin";
}
function canEditRotation(role: Role | null) {
  return role === "creator" || role === "admin" || role === "treasurer";
}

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

/** Shown to regular members — just their rotation slot */
function MyRotationCard({ member, chama }: { member: Member; chama: any }) {
  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardContent className="py-6 px-6 text-center space-y-2">
        <Trophy className="w-8 h-8 text-primary mx-auto" />
        <p className="text-xs font-semibold text-primary uppercase tracking-wide">Your Rotation Position</p>
        <p className="text-5xl font-bold text-foreground">#{member.position}</p>
        <p className="text-sm text-muted-foreground">
          You are rotation number <strong>{member.position}</strong> in this chama.
        </p>
        {chama?.contributionAmount && (
          <p className="text-xs text-muted-foreground">
            Contribution: {formatCurrency(parseFloat(chama.contributionAmount), chama.currency ?? "KES")} · {chama.frequency}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function MembersPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const cid = parseInt(chamaId);
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data: me } = useGetMe();
  const { data: chama } = useGetChama(cid);
  const { data: members, isLoading } = useListMembers(cid);
  const addMember    = useAddMember();
  const updateMember = useUpdateMember();
  const removeMember = useRemoveMember();
  const reorder      = useReorderMembers();

  // Derive current user's role in this chama
  const myMember = members?.find((m: Member) => m.userId === me?.id) ?? null;
  const myRole = (myMember?.role ?? null) as Role | null;

  const isMember = myRole === "member";           // plain member — read-only view
  const canManage = canManageMembers(myRole);      // creator / admin
  const canRotate = canEditRotation(myRole);       // creator / admin / treasurer

  // Add member form
  const [showForm, setShowForm]   = useState(false);
  const [form, setForm]           = useState({ firstName: "", lastName: "", email: "" });
  const [formError, setFormError] = useState("");

  // Rotation editing state
  const [editingRotation, setEditingRotation] = useState(false);
  const [rotationDraft, setRotationDraft]     = useState<Record<number, number>>({});

  useEffect(() => {
    if (members) {
      const map: Record<number, number> = {};
      members.forEach((m: Member) => { map[m.id] = m.position; });
      setRotationDraft(map);
    }
  }, [members]);

  function invalidate() { qc.invalidateQueries({ queryKey: getListMembersQueryKey(cid) }); }

  function upd(k: string) {
    return (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value }));
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    addMember.mutate({ chamaId: cid, data: { firstName: form.firstName, lastName: form.lastName, email: form.email } }, {
      onSuccess: () => { invalidate(); setForm({ firstName: "", lastName: "", email: "" }); setShowForm(false); },
      onError: (err: any) => setFormError(err?.data?.error ?? "Failed to add member"),
    });
  }

  function handleSuspend(memberId: number) {
    updateMember.mutate({ chamaId: cid, memberId, data: { status: "suspended" as any } }, { onSuccess: invalidate });
  }
  function handleActivate(memberId: number) {
    updateMember.mutate({ chamaId: cid, memberId, data: { status: "active" as any } }, { onSuccess: invalidate });
  }
  function handleRemove(memberId: number) {
    if (!confirm("Remove this member from the chama?")) return;
    removeMember.mutate({ chamaId: cid, memberId }, { onSuccess: invalidate });
  }
  function handleSetRole(memberId: number, role: "admin" | "treasurer" | "member") {
    updateMember.mutate({ chamaId: cid, memberId, data: { role } }, {
      onSuccess: () => { invalidate(); toast({ title: "Role updated" }); },
    });
  }

  function handleRandomize() {
    if (!members) return;
    const ids = members.map((m: Member) => m.id);
    const shuffled = [...ids];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const newDraft: Record<number, number> = {};
    ids.forEach((id, idx) => { newDraft[id] = shuffled[idx]; });
    setRotationDraft(newDraft);
  }

  function handleSaveRotation() {
    const positions = Object.entries(rotationDraft).map(([memberId, position]) => ({
      memberId: parseInt(memberId), position,
    }));
    reorder.mutate({ chamaId: cid, data: { positions } }, {
      onSuccess: () => { invalidate(); setEditingRotation(false); toast({ title: "Rotation order saved" }); },
      onError: () => toast({ title: "Failed to save rotation", variant: "destructive" }),
    });
  }

  const sortedMembers = members
    ? [...members].sort((a: Member, b: Member) =>
        (rotationDraft[a.id] ?? a.position) - (rotationDraft[b.id] ?? b.position))
    : [];

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Link href={`/chamas/${chamaId}`} className="hover:text-foreground">{chama?.name ?? "Chama"}</Link>
            <span>/</span><span>Members</span>
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h1 className="text-xl font-bold">Members {members?.length ? `(${members.length})` : ""}</h1>

            {/* Action buttons — gated by role */}
            <div className="flex items-center gap-2">
              {!editingRotation ? (
                <>
                  {canRotate && (
                    <Button size="sm" variant="outline" onClick={() => setEditingRotation(true)}>
                      <GripVertical className="w-4 h-4 mr-1.5" />Edit Rotation
                    </Button>
                  )}
                  {canManage && (
                    <Button size="sm" onClick={() => { setShowForm(v => !v); setFormError(""); }}>
                      {showForm ? <><X className="w-4 h-4 mr-1.5" />Cancel</> : <><UserPlus className="w-4 h-4 mr-1.5" />Add Member</>}
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <Button size="sm" variant="outline" onClick={handleRandomize}>
                    <Shuffle className="w-4 h-4 mr-1.5" />Randomize
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => {
                    const map: Record<number, number> = {};
                    members?.forEach((m: Member) => { map[m.id] = m.position; });
                    setRotationDraft(map);
                    setEditingRotation(false);
                  }}>
                    <X className="w-4 h-4 mr-1.5" />Cancel
                  </Button>
                  <Button size="sm" onClick={handleSaveRotation} disabled={reorder.isPending}>
                    <Save className="w-4 h-4 mr-1.5" />{reorder.isPending ? "Saving..." : "Save Order"}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="border-b border-border"><ChamaNav chamaId={chamaId} /></div>

        {/* Regular member: show their rotation slot prominently, then the full list read-only */}
        {isMember && myMember && (
          <MyRotationCard member={myMember} chama={chama} />
        )}

        {/* Invite code — only admins/creators see it */}
        {canManage && chama?.inviteCode && <InviteCodeCard code={chama.inviteCode} />}

        {/* Rotation edit hint */}
        {editingRotation && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
            <strong>Editing rotation order.</strong> Type a number next to each member to set their payout position, or click <strong>Randomize</strong> to auto-assign. Click <strong>Save Order</strong> when done.
          </div>
        )}

        {/* Add Member Form — admins only */}
        {canManage && showForm && !editingRotation && (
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
                    <Input id="firstName" value={form.firstName} onChange={upd("firstName")} placeholder="Jane" required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lastName">Last Name</Label>
                    <Input id="lastName" value={form.lastName} onChange={upd("lastName")} placeholder="Wanjiku" required />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email Address</Label>
                  <Input id="email" type="email" value={form.email} onChange={upd("email")} placeholder="jane@example.com" required />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={addMember.isPending} className="flex-1">
                    {addMember.isPending ? "Adding..." : "Add Member"}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Members List */}
        {isLoading ? (
          <div className="space-y-3">{[1, 2, 3].map(i => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
        ) : !sortedMembers.length ? (
          <Card className="border-dashed">
            <CardContent className="py-14 text-center">
              <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="font-medium text-sm mb-1">No members yet</p>
              <p className="text-muted-foreground text-sm">Click "Add Member" to get started</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {isMember
              ? /* Regular members see the full list read-only (no positions, no actions) */ (
                <>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide px-1">All Members</p>
                  {sortedMembers.map((member: Member, idx: number) => (
                    <Card key={member.id} className={member.id === myMember?.id ? "border-primary/40 bg-primary/5" : ""}>
                      <CardContent className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-muted-foreground w-6 text-center font-mono shrink-0">
                            #{member.position || idx + 1}
                          </span>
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
                                {member.id === myMember?.id && (
                                  <span className="ml-1.5 text-xs text-primary font-semibold">(you)</span>
                                )}
                              </p>
                              <Badge variant="outline" className={`text-xs ${ROLE_COLORS[member.role] ?? ""}`}>
                                {member.role}
                              </Badge>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </>
              )
              : /* Admin / Treasurer — full list with rotation editing and actions */ (
                sortedMembers.map((member: Member) => (
                  <Card key={member.id} className={editingRotation ? "border-amber-200/60" : ""}>
                    <CardContent className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {editingRotation ? (
                          <Input
                            type="number"
                            min={1}
                            max={members?.length ?? 99}
                            value={rotationDraft[member.id] ?? ""}
                            onChange={e => setRotationDraft(d => ({ ...d, [member.id]: parseInt(e.target.value) || 0 }))}
                            className="w-14 h-8 text-center font-mono text-sm px-1"
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground w-6 text-center font-mono shrink-0">
                            #{rotationDraft[member.id] ?? member.position}
                          </span>
                        )}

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
                            <Badge variant="outline" className={`text-xs ${ROLE_COLORS[member.role] ?? ""}`}>
                              {member.role}
                            </Badge>
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[member.status] ?? ""}`}>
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

                        {/* Actions dropdown — only admins, hidden in rotation-edit mode, hidden for creator/self */}
                        {canManage && !editingRotation && member.role !== "creator" && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="w-8 h-8 shrink-0">
                                <MoreHorizontal className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {member.role !== "treasurer" && (
                                <DropdownMenuItem onClick={() => handleSetRole(member.id, "treasurer")}>
                                  Make Treasurer
                                </DropdownMenuItem>
                              )}
                              {member.role !== "admin" && (
                                <DropdownMenuItem onClick={() => handleSetRole(member.id, "admin")}>
                                  Make Admin
                                </DropdownMenuItem>
                              )}
                              {member.role !== "member" && (
                                <DropdownMenuItem onClick={() => handleSetRole(member.id, "member")}>
                                  Set as Member
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              {member.status === "active"
                                ? <DropdownMenuItem onClick={() => handleSuspend(member.id)}>
                                    <UserX className="w-4 h-4 mr-2" />Suspend
                                  </DropdownMenuItem>
                                : <DropdownMenuItem onClick={() => handleActivate(member.id)}>
                                    <UserCheck className="w-4 h-4 mr-2" />Activate
                                  </DropdownMenuItem>}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-destructive" onClick={() => handleRemove(member.id)}>
                                Remove from Chama
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))
              )
            }
          </div>
        )}
      </div>
    </Layout>
  );
}
