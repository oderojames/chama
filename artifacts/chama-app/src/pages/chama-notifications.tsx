import { useParams } from "wouter";
import {
  useListNotifications, useMarkNotificationRead, useMarkAllNotificationsRead,
  getListNotificationsQueryKey, useGetChama,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import ChamaNav from "@/components/chama-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, CheckCheck, Info, CreditCard, Gift, UserPlus, Settings } from "lucide-react";
import { formatRelative } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { Link } from "wouter";

const TYPE_META: Record<string, { color: string; Icon: React.ElementType }> = {
  contribution_due:  { color: "bg-yellow-100 text-yellow-700",   Icon: CreditCard },
  payment_received:  { color: "bg-green-100 text-green-700",     Icon: CreditCard },
  payout_received:   { color: "bg-primary/10 text-primary",      Icon: Gift       },
  invitation:        { color: "bg-blue-100 text-blue-700",       Icon: UserPlus   },
  chama_update:      { color: "bg-purple-100 text-purple-700",   Icon: Settings   },
  general:           { color: "bg-gray-100 text-gray-600",       Icon: Info       },
};

export default function ChamaNotificationsPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const cid = parseInt(chamaId);
  const qc = useQueryClient();

  const { data: chama } = useGetChama(cid);
  const { data: allNotifications, isLoading } = useListNotifications();
  const markRead    = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  function invalidate() { qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() }); }

  // Filter to only this chama's notifications (chamaId matches OR null/undefined for global ones)
  const notifications = allNotifications?.filter(
    (n: any) => n.chamaId === cid || n.chamaId == null
  ) ?? [];

  const unread = notifications.filter((n: any) => !n.read).length;

  function handleMarkRead(id: number) {
    markRead.mutate({ notificationId: id }, { onSuccess: invalidate });
  }

  function handleMarkAll() {
    markAllRead.mutate(undefined, { onSuccess: invalidate });
  }

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Link href={`/chamas/${chamaId}`} className="hover:text-foreground">
              {chama?.name ?? "Chama"}
            </Link>
            <span>/</span>
            <span>Notifications</span>
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h1 className="text-xl font-bold">Notifications</h1>
              <p className="text-sm text-muted-foreground">
                {unread > 0 ? `${unread} unread` : "You're all caught up"}
              </p>
            </div>
            {unread > 0 && (
              <Button variant="outline" size="sm" onClick={handleMarkAll} disabled={markAllRead.isPending}>
                <CheckCheck className="w-4 h-4 mr-2" />Mark all read
              </Button>
            )}
          </div>
        </div>

        <div className="border-b border-border">
          <ChamaNav chamaId={chamaId} />
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 rounded-xl" />)}
          </div>
        ) : !notifications.length ? (
          <Card className="border-dashed">
            <CardContent className="py-16 text-center">
              <Bell className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="font-medium text-sm mb-1">No notifications yet</p>
              <p className="text-sm text-muted-foreground">
                You'll see updates about contributions, payouts, and chama activity here.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {notifications.map((n: any) => {
              const meta = TYPE_META[n.type] ?? TYPE_META.general;
              const { Icon } = meta;
              return (
                <Card
                  key={n.id}
                  className={cn(
                    "cursor-pointer transition-colors hover:shadow-sm",
                    !n.read && "border-primary/30 bg-primary/[0.03]"
                  )}
                  onClick={() => !n.read && handleMarkRead(n.id)}
                >
                  <CardContent className="py-3 px-4">
                    <div className="flex items-start gap-3">
                      <div className={cn(
                        "w-9 h-9 rounded-lg flex items-center justify-center shrink-0",
                        meta.color
                      )}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className={cn("text-sm", !n.read && "font-semibold")}>{n.title}</p>
                          {!n.read && (
                            <div className="w-2 h-2 rounded-full bg-primary shrink-0 mt-1.5" />
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                        <p className="text-xs text-muted-foreground mt-1">{formatRelative(n.createdAt)}</p>
                      </div>
                    </div>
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
