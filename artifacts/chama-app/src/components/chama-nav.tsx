import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useGetMe, useListMembers } from "@workspace/api-client-react";

type Role = "creator" | "admin" | "treasurer" | "member" | null;

const ADMIN_TABS = [
  { href: "",              label: "Overview"      },
  { href: "/members",     label: "Members"       },
  { href: "/contributions", label: "Contributions" },
  { href: "/cycles",      label: "Cycles"        },
  { href: "/invitations", label: "Invitations"   },
  { href: "/reports",     label: "Reports"       },
  { href: "/settings",    label: "Settings"      },
];

const MEMBER_TABS = [
  { href: "",               label: "Overview"       },
  { href: "/members",       label: "Members"        },
  { href: "/contributions", label: "Contributions"  },
  { href: "/notifications", label: "Notifications"  },
];

export default function ChamaNav({ chamaId }: { chamaId: string }) {
  const [location] = useLocation();
  const base = `/chamas/${chamaId}`;

  const { data: me } = useGetMe();
  const { data: members } = useListMembers(parseInt(chamaId));

  const myMember = members?.find((m: any) => m.userId === me?.id);
  const role = (myMember?.role ?? null) as Role;

  const isPlainMember = role === "member";
  const tabs = isPlainMember ? MEMBER_TABS : ADMIN_TABS;

  return (
    <div className="flex gap-1 overflow-x-auto pb-1 -mb-px">
      {tabs.map(tab => {
        const href = `${base}${tab.href}`;
        const isActive = tab.href === ""
          ? location === base || location === `${base}/`
          : location.startsWith(href);
        return (
          <Link key={tab.href} href={href}
            className={cn(
              "px-4 py-2 text-sm font-medium whitespace-nowrap rounded-t-lg transition-colors border-b-2",
              isActive
                ? "border-primary text-primary bg-primary/5"
                : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
            )}>
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
