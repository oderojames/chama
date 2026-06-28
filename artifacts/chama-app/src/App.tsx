import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { getToken } from "./lib/auth";
import LoginPage from "./pages/login";
import RegisterPage from "./pages/register";
import DashboardPage from "./pages/dashboard";
import ChamaDetailPage from "./pages/chama-detail";
import ChamaNewPage from "./pages/chama-new";
import MembersPage from "./pages/members";
import ContributionsPage from "./pages/contributions";
import CyclesPage from "./pages/cycles";
import InvitationsPage from "./pages/invitations";
import ReportsPage from "./pages/reports";
import ChamaSettingsPage from "./pages/chama-settings";
import NotificationsPage from "./pages/notifications";
import ChamaNotificationsPage from "./pages/chama-notifications";
import ProfilePage from "./pages/profile";
import AdminPage from "./pages/admin";
import NotFound from "./pages/not-found";

setAuthTokenGetter(getToken);

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

function PrivateRoute({ component: Component }: { component: React.ComponentType }) {
  const token = getToken();
  if (!token) return <Redirect to="/login" />;
  return <Component />;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={LoginPage} />
      <Route path="/register" component={RegisterPage} />
      <Route path="/" component={() => <PrivateRoute component={DashboardPage} />} />
      <Route path="/dashboard" component={() => <PrivateRoute component={DashboardPage} />} />
      <Route path="/chamas/new" component={() => <PrivateRoute component={ChamaNewPage} />} />
      <Route path="/chamas/:chamaId/members" component={() => <PrivateRoute component={MembersPage} />} />
      <Route path="/chamas/:chamaId/contributions" component={() => <PrivateRoute component={ContributionsPage} />} />
      <Route path="/chamas/:chamaId/cycles" component={() => <PrivateRoute component={CyclesPage} />} />
      <Route path="/chamas/:chamaId/invitations" component={() => <PrivateRoute component={InvitationsPage} />} />
      <Route path="/chamas/:chamaId/reports" component={() => <PrivateRoute component={ReportsPage} />} />
      <Route path="/chamas/:chamaId/settings" component={() => <PrivateRoute component={ChamaSettingsPage} />} />
      <Route path="/chamas/:chamaId/notifications" component={() => <PrivateRoute component={ChamaNotificationsPage} />} />
      <Route path="/chamas/:chamaId" component={() => <PrivateRoute component={ChamaDetailPage} />} />
      <Route path="/notifications" component={() => <PrivateRoute component={NotificationsPage} />} />
      <Route path="/profile" component={() => <PrivateRoute component={ProfilePage} />} />
      <Route path="/admin" component={() => <PrivateRoute component={AdminPage} />} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
