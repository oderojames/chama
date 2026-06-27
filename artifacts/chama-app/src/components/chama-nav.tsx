import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "", label: "Overview" },
  { href: "/members", label: "Members" },
  { href: "/contributions", label: "Contributions" },
  { href: "/cycles", label: "Cycles" },
  { href: "/invitations", label: "Invitations" },
  { href: "/reports", label: "Reports" },
  { href: "/settings", label: "Settings" },
];

export default function ChamaNav({ chamaId }: { chamaId: string }) {
  const [location] = useLocation();
  const base = `/chamas/${chamaId}`;

  return (
    <div className="flex gap-1 overflow-x-auto pb-1 -mb-px">
      {TABS.map(tab => {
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
