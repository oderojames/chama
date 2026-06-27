import { useEffect, useState } from "react";
import {
  useGetProfile, useUpdateProfile, useChangePassword,
  getGetProfileQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";

export default function ProfilePage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: profile, isLoading } = useGetProfile();
  const updateProfile = useUpdateProfile();
  const changePassword = useChangePassword();

  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "" });
  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [pwError, setPwError] = useState("");

  useEffect(() => {
    if (profile) setForm({ firstName: profile.firstName, lastName: profile.lastName, phone: profile.phone });
  }, [profile]);

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    updateProfile.mutate({ data: form }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetProfileQueryKey() });
        toast({ title: "Profile updated" });
      },
    });
  }

  function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError("");
    if (pwForm.newPassword !== pwForm.confirm) { setPwError("Passwords do not match"); return; }
    changePassword.mutate({ data: { currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword } }, {
      onSuccess: () => {
        toast({ title: "Password changed" });
        setPwForm({ currentPassword: "", newPassword: "", confirm: "" });
      },
      onError: (err: any) => setPwError(err?.data?.error ?? "Failed to change password"),
    });
  }

  const initials = profile ? `${profile.firstName[0]}${profile.lastName[0]}` : "?";

  return (
    <Layout>
      <div className="max-w-xl mx-auto space-y-5">
        <h1 className="text-xl font-bold">Profile</h1>

        {isLoading ? <Skeleton className="h-24 rounded-xl" /> : (
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4 mb-6">
                <Avatar className="w-16 h-16">
                  <AvatarFallback className="bg-primary/10 text-primary text-xl font-bold">{initials}</AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-bold text-lg">{profile?.firstName} {profile?.lastName}</p>
                  <p className="text-sm text-muted-foreground">{profile?.email}</p>
                  <Badge variant="outline" className="text-xs mt-1 capitalize">{profile?.role}</Badge>
                </div>
              </div>
              <div className="text-xs text-muted-foreground mb-4">
                Member since {formatDate(profile?.createdAt as any)}
              </div>
              <Separator className="mb-5" />
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>First name</Label>
                    <Input value={form.firstName} onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Last name</Label>
                    <Input value={form.lastName} onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))} required />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Phone</Label>
                  <Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} required />
                </div>
                <Button type="submit" disabled={updateProfile.isPending}>{updateProfile.isPending ? "Saving..." : "Save Changes"}</Button>
              </form>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle className="text-sm">Change Password</CardTitle></CardHeader>
          <form onSubmit={handleChangePassword}>
            <CardContent className="space-y-4">
              {pwError && <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive">{pwError}</div>}
              <div className="space-y-1.5">
                <Label>Current password</Label>
                <Input type="password" value={pwForm.currentPassword} onChange={e => setPwForm(f => ({ ...f, currentPassword: e.target.value }))} required />
              </div>
              <div className="space-y-1.5">
                <Label>New password</Label>
                <Input type="password" value={pwForm.newPassword} onChange={e => setPwForm(f => ({ ...f, newPassword: e.target.value }))} minLength={6} required />
              </div>
              <div className="space-y-1.5">
                <Label>Confirm new password</Label>
                <Input type="password" value={pwForm.confirm} onChange={e => setPwForm(f => ({ ...f, confirm: e.target.value }))} required />
              </div>
              <Button type="submit" disabled={changePassword.isPending}>{changePassword.isPending ? "Changing..." : "Change Password"}</Button>
            </CardContent>
          </form>
        </Card>
      </div>
    </Layout>
  );
}
