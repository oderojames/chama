import {
  useListNotifications, useMarkNotificationRead, useMarkAllNotificationsRead,
  getListNotificationsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelative } from "@/lib/utils";
import { Bell, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Record<string, string> = {
  contribution_due: "bg-yellow-100 text-yellow-700",
  payment_received: "bg-green-100 text-green-700",
  payout_received: "bg-primary/10 text-primary",
  invitation: "bg-blue-100 text-blue-700",
  chama_update: "bg-purple-100 text-purple-700",
  general: "bg-gray-100 text-gray-600",
};

export default function NotificationsPage() {
  const qc = useQueryClient();
  const { data: notifications, isLoading } = useListNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  function invalidate() { qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() }); }

  function handleMarkRead(id: number) {
    markRead.mutate({ notificationId: id }, { onSuccess: invalidate });
  }

  function handleMarkAll() {
    markAllRead.mutate(undefined, { onSuccess: invalidate });
  }

  const unread = notifications?.filter(n => !n.read).length ?? 0;

  return (
    <Layout>
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Notifications</h1>
            <p className="text-sm text-muted-foreground">{unread} unread</p>
          </div>
          {unread > 0 && (
            <Button variant="outline" size="sm" onClick={handleMarkAll} disabled={markAllRead.isPending}>
              <CheckCheck className="w-4 h-4 mr-2" />Mark all read
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
        ) : !notifications?.length ? (
          <Card className="border-dashed"><CardContent className="py-12 text-center">
            <Bell className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No notifications yet</p>
          </CardContent></Card>
        ) : (
          <div className="space-y-2">
            {notifications.map(n => (
              <Card
                key={n.id}
                className={cn("cursor-pointer transition-colors hover:shadow-sm", !n.read && "border-primary/30 bg-primary/[0.02]")}
                onClick={() => !n.read && handleMarkRead(n.id)}
              >
                <CardContent className="py-3 px-4">
                  <div className="flex items-start gap-3">
                    <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-sm", TYPE_ICONS[n.type] ?? TYPE_ICONS.general)}>
                      <Bell className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className={cn("text-sm", !n.read && "font-semibold")}>{n.title}</p>
                        {!n.read && <div className="w-2 h-2 rounded-full bg-primary shrink-0 mt-1.5" />}
                      </div>
                      <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                      <p className="text-xs text-muted-foreground mt-1">{formatRelative(n.createdAt)}</p>
                    </div>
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
