import { useParams } from "wouter";
import { useListMembers, useGetChama, useUpdateMember, useRemoveMember, getListMembersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import ChamaNav from "@/components/chama-nav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, UserCheck, UserX, Users } from "lucide-react";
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

export default function MembersPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const qc = useQueryClient();
  const { data: chama } = useGetChama(parseInt(chamaId));
  const { data: members, isLoading } = useListMembers(parseInt(chamaId));
  const updateMember = useUpdateMember();
  const removeMember = useRemoveMember();

  function invalidate() { qc.invalidateQueries({ queryKey: getListMembersQueryKey(parseInt(chamaId)) }); }

  function handleSuspend(memberId: number) {
    updateMember.mutate({ chamaId: parseInt(chamaId), memberId, data: { status: "suspended" as any } }, { onSuccess: invalidate });
  }
  function handleActivate(memberId: number) {
    updateMember.mutate({ chamaId: parseInt(chamaId), memberId, data: { status: "active" as any } }, { onSuccess: invalidate });
  }
  function handleRemove(memberId: number) {
    if (!confirm("Remove this member?")) return;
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
          <h1 className="text-xl font-bold">Members</h1>
        </div>
        <div className="border-b border-border"><ChamaNav chamaId={chamaId} /></div>

        {isLoading ? (
          <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
        ) : !members?.length ? (
          <Card className="border-dashed"><CardContent className="py-10 text-center">
            <Users className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-muted-foreground text-sm">No members yet</p>
          </CardContent></Card>
        ) : (
          <div className="space-y-2">
            {members.map(member => (
              <Card key={member.id}>
                <CardContent className="py-3 px-4">
                  <div className="flex items-center gap-4">
                    <span className="text-xs text-muted-foreground w-6 text-center">#{member.position}</span>
                    <Avatar className="w-9 h-9">
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
                        {member.user ? `${member.user.firstName[0]}${member.user.lastName[0]}` : "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-sm">{member.user ? `${member.user.firstName} ${member.user.lastName}` : "Unknown"}</p>
                        <Badge variant="outline" className={`text-xs ${ROLE_COLORS[member.role]}`}>{member.role}</Badge>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[member.status]}`}>{member.status}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{member.user?.email} · Joined {formatDate(member.joinedAt)}</p>
                    </div>
                    <div className="text-right hidden sm:block">
                      <p className="text-sm font-semibold">{formatCurrency(member.totalContributed ?? 0, chama?.currency ?? "KES")}</p>
                      <p className="text-xs text-muted-foreground">contributed</p>
                    </div>
                    {member.role !== "creator" && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="w-8 h-8 shrink-0">
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {member.status === "active"
                            ? <DropdownMenuItem onClick={() => handleSuspend(member.id)}><UserX className="w-4 h-4 mr-2" />Suspend</DropdownMenuItem>
                            : <DropdownMenuItem onClick={() => handleActivate(member.id)}><UserCheck className="w-4 h-4 mr-2" />Activate</DropdownMenuItem>}
                          <DropdownMenuItem className="text-destructive" onClick={() => handleRemove(member.id)}>Remove</DropdownMenuItem>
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
