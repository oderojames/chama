import { useState, useEffect, useRef } from "react";
import { useParams, useLocation } from "wouter";
import {
  useGetChamaContributions, useGetChama, getGetChamaContributionsQueryKey,
  useGetMe, useListMembers, type Member,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/layout";
import ChamaNav from "@/components/chama-nav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  CreditCard, CheckCircle2, Clock, XCircle, Smartphone, Building2,
  ShieldCheck, Loader2, AlertCircle, CheckCheck,
} from "lucide-react";
import { Link } from "wouter";
import { getToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";

const STATUS_COLORS: Record<string, string> = {
  paid:     "bg-green-100 text-green-800 border-green-200",
  pending:  "bg-yellow-100 text-yellow-800 border-yellow-200",
  failed:   "bg-red-100 text-red-800 border-red-200",
  refunded: "bg-gray-100 text-gray-700 border-gray-200",
};

const STATUS_ICONS: Record<string, React.ElementType> = {
  paid: CheckCircle2, pending: Clock, failed: XCircle, refunded: CreditCard,
};

type PayStep = "choose" | "details" | "processing" | "otp" | "pending_mobile" | "success" | "error";
type Channel  = "card" | "mobile_money";

async function apiPost(path: string, body: unknown) {
  const res = await fetch(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Request failed");
  return json;
}

async function apiGet(path: string) {
  const res = await fetch(`/api${path}`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Request failed");
  return json;
}

export default function ContributionsPage() {
  const { chamaId } = useParams<{ chamaId: string }>();
  const cid = parseInt(chamaId);
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data: chama }         = useGetChama(cid);
  const { data: contributions, isLoading } = useGetChamaContributions(cid);
  const { data: me }            = useGetMe();
  const { data: members }       = useListMembers(cid);

  // Find current member + active cycle
  const myMember = members?.find((m: Member) => m.userId === me?.id) ?? null;
  const activeCycleId = contributions?.[0]?.cycleId ?? 1;

  // Modal state
  const [open, setOpen]         = useState(false);
  const [step, setStep]         = useState<PayStep>("choose");
  const [channel, setChannel]   = useState<Channel>("card");
  const [phone, setPhone]       = useState((myMember as any)?.paymentPhone ?? "");
  const [consent, setConsent]   = useState(false);
  const [otp, setOtp]           = useState("");
  const [pendingRef, setPendingRef] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Sync phone from member data when it loads
  useEffect(() => {
    const p = (myMember as any)?.paymentPhone;
    if (p) setPhone(p);
  }, [(myMember as any)?.paymentPhone]);

  // Handle return from Paystack redirect (card/bank payments)
  const [location] = useLocation();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("trxref") ?? params.get("reference");
    if (!ref) return;
    // Remove query params from URL
    window.history.replaceState({}, "", window.location.pathname);
    verifyRedirect(ref);
  }, []);

  async function verifyRedirect(ref: string) {
    try {
      await apiGet(`/contributions/verify/${ref}`);
      qc.invalidateQueries({ queryKey: getGetChamaContributionsQueryKey(cid) });
      toast({ title: "Payment confirmed!", description: "Your contribution has been recorded." });
    } catch {
      toast({ title: "Could not verify payment", variant: "destructive" });
    }
  }

  function invalidate() {
    qc.invalidateQueries({ queryKey: getGetChamaContributionsQueryKey(cid) });
  }

  function openModal() {
    setStep("choose");
    setChannel("card");
    setOtp("");
    setPendingRef("");
    setErrorMsg("");
    setConsent(false);
    setOpen(true);
  }

  function stopPolling() {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }

  function startPolling(reference: string) {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const data = await apiGet(`/contributions/check/${reference}`);
        if (data.success) {
          stopPolling();
          setStep("success");
          invalidate();
        } else if (data.status === "failed") {
          stopPolling();
          setErrorMsg("Payment failed. Please try again.");
          setStep("error");
        }
      } catch { /* keep polling */ }
    }, 4000);
  }

  async function handleSubmit() {
    if (!consent) {
      setErrorMsg("You must agree to automatic recurring billing to contribute.");
      return;
    }
    setErrorMsg("");
    setStep("processing");

    const callbackUrl = `${window.location.origin}${import.meta.env.BASE_URL}chamas/${chamaId}/contributions`;

    try {
      const data = await apiPost(`/chamas/${chamaId}/contributions/initiate`, {
        cycleId: activeCycleId,
        callbackUrl,
        channel,
        phone: channel === "mobile_money" ? phone : undefined,
        consentToRecurring: true,
      });

      if (data.type === "redirect") {
        // Redirect to Paystack page
        window.location.href = data.authorizationUrl;
        return;
      }

      if (data.type === "mobile_money") {
        setPendingRef(data.reference);
        if (data.requiresOtp) {
          setStep("otp");
        } else {
          setStep("pending_mobile");
          startPolling(data.reference);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message ?? "Payment failed. Please try again.");
      setStep("error");
    }
  }

  async function handleOtpSubmit() {
    setStep("processing");
    try {
      const data = await apiPost(`/chamas/${chamaId}/contributions/submit-otp`, {
        reference: pendingRef, otp,
      });
      if (data.success) {
        setStep("success");
        invalidate();
      } else {
        setStep("pending_mobile");
        startPolling(pendingRef);
      }
    } catch (err: any) {
      setErrorMsg(err.message ?? "OTP verification failed.");
      setStep("error");
    }
  }

  // Cleanup polling on unmount
  useEffect(() => { return () => stopPolling(); }, []);

  const paid    = contributions?.filter(c => c.status === "paid").length    ?? 0;
  const pending = contributions?.filter(c => c.status === "pending").length ?? 0;
  const amount  = chama?.contributionAmount ? parseFloat(String(chama.contributionAmount)) : 0;
  const currency = chama?.currency ?? "KES";

  const myContribs = contributions?.filter(c => c.memberId === myMember?.id) ?? [];
  const hasPaidThisCycle = myContribs.some(c => c.cycleId === activeCycleId && c.status === "paid");

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Link href={`/chamas/${chamaId}`} className="hover:text-foreground">{chama?.name ?? "Chama"}</Link>
            <span>/</span><span>Contributions</span>
          </div>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h1 className="text-xl font-bold">Contributions</h1>
            {hasPaidThisCycle ? (
              <div className="flex items-center gap-2 text-sm text-green-700 font-medium bg-green-50 border border-green-200 rounded-lg px-3 py-2">
                <CheckCheck className="w-4 h-4" />This cycle paid ✓
              </div>
            ) : (
              <Button onClick={openModal}>
                <CreditCard className="w-4 h-4 mr-2" />Pay Contribution
              </Button>
            )}
          </div>
        </div>

        <div className="border-b border-border"><ChamaNav chamaId={chamaId} /></div>

        <div className="grid grid-cols-3 gap-4">
          <Card><CardContent className="pt-4">
            <p className="text-2xl font-bold text-green-700">{paid}</p>
            <p className="text-xs text-muted-foreground">Paid this cycle</p>
          </CardContent></Card>
          <Card><CardContent className="pt-4">
            <p className="text-2xl font-bold text-yellow-700">{pending}</p>
            <p className="text-xs text-muted-foreground">Pending</p>
          </CardContent></Card>
          <Card><CardContent className="pt-4">
            <p className="text-2xl font-bold">{formatCurrency(amount * paid, currency)}</p>
            <p className="text-xs text-muted-foreground">Total collected</p>
          </CardContent></Card>
        </div>

        {isLoading ? (
          <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
        ) : !contributions?.length ? (
          <Card className="border-dashed"><CardContent className="py-10 text-center">
            <CreditCard className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm font-medium mb-1">No contributions recorded yet</p>
            <p className="text-sm text-muted-foreground">Click "Pay Contribution" to make your first payment.</p>
          </CardContent></Card>
        ) : (
          <Card>
            <CardHeader><CardTitle className="text-sm">Contribution History</CardTitle></CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {contributions.map(c => {
                  const Icon = STATUS_ICONS[c.status] ?? CreditCard;
                  const isMe = c.memberId === myMember?.id;
                  return (
                    <div key={c.id} className={`flex items-center gap-4 px-5 py-3 ${isMe ? "bg-primary/[0.02]" : ""}`}>
                      <Icon className={`w-4 h-4 shrink-0 ${c.status === "paid" ? "text-green-600" : c.status === "pending" ? "text-yellow-600" : "text-red-600"}`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">
                          {c.member?.user ? `${c.member.user.firstName} ${c.member.user.lastName}` : "Unknown"}
                          {isMe && <span className="ml-1.5 text-xs text-primary font-semibold">(you)</span>}
                        </p>
                        <p className="text-xs text-muted-foreground">Cycle {c.cycleId} · {formatDate(c.paidAt ?? c.createdAt)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold">{formatCurrency(c.amount, c.currency)}</p>
                        <Badge variant="outline" className={`text-xs ${STATUS_COLORS[c.status]}`}>{c.status}</Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* ── Payment Modal ─────────────────────────────────────────────────────── */}
      <Dialog open={open} onOpenChange={v => { if (!v) stopPolling(); setOpen(v); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Pay Contribution</DialogTitle>
            <DialogDescription>
              {chama?.name} · {formatCurrency(amount, currency)} · {chama?.frequency}
            </DialogDescription>
          </DialogHeader>

          {/* Step: Choose payment method */}
          {step === "choose" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">How would you like to pay?</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => { setChannel("mobile_money"); setStep("details"); }}
                  className="flex flex-col items-center gap-2 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 p-5 transition-colors text-left"
                >
                  <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
                    <Smartphone className="w-5 h-5 text-green-700" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">M-Pesa / Mobile</p>
                    <p className="text-xs text-muted-foreground">Pay via mobile money</p>
                  </div>
                </button>
                <button
                  onClick={() => { setChannel("card"); setStep("details"); }}
                  className="flex flex-col items-center gap-2 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 p-5 transition-colors text-left"
                >
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                    <Building2 className="w-5 h-5 text-blue-700" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">Card / Bank</p>
                    <p className="text-xs text-muted-foreground">Debit, credit, or bank</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Step: Enter details + consent */}
          {step === "details" && (
            <div className="space-y-5">
              <button
                onClick={() => setStep("choose")}
                className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
              >
                ← Back
              </button>

              {channel === "mobile_money" ? (
                <div className="space-y-2">
                  <Label htmlFor="phone">M-Pesa Phone Number</Label>
                  <div className="flex gap-2 items-center">
                    <span className="text-sm text-muted-foreground border rounded-lg px-3 py-2 bg-muted/40 shrink-0">+254</span>
                    <Input
                      id="phone"
                      type="tel"
                      placeholder="07XXXXXXXX"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      className="flex-1"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    You'll receive an M-Pesa prompt on this number to approve the payment.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-800">
                  You'll be redirected to a secure payment page where you can enter your card or bank details.
                </div>
              )}

              {/* Mandatory recurring billing consent */}
              <div className="rounded-xl border-2 border-primary/30 bg-primary/5 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-sm">Automatic recurring payments</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      As a chama member, contributions are mandatory. Your payment details will be
                      saved so you are automatically charged <strong>{formatCurrency(amount, currency)}</strong> every <strong>{chama?.frequency ?? "cycle"}</strong>.
                    </p>
                  </div>
                </div>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={e => setConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-primary shrink-0"
                  />
                  <span className="text-sm">
                    I understand and agree to be automatically charged {formatCurrency(amount, currency)} each {chama?.frequency ?? "cycle"} as a member of {chama?.name}.
                  </span>
                </label>
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 rounded-lg bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {errorMsg}
                </div>
              )}

              <Button
                className="w-full"
                disabled={!consent || (channel === "mobile_money" && !phone)}
                onClick={handleSubmit}
              >
                {channel === "mobile_money"
                  ? <><Smartphone className="w-4 h-4 mr-2" />Send M-Pesa Prompt</>
                  : <><CreditCard className="w-4 h-4 mr-2" />Continue to Payment</>}
              </Button>
            </div>
          )}

          {/* Step: Processing */}
          {step === "processing" && (
            <div className="py-8 flex flex-col items-center gap-4 text-center">
              <Loader2 className="w-10 h-10 text-primary animate-spin" />
              <div>
                <p className="font-semibold">Processing payment…</p>
                <p className="text-sm text-muted-foreground mt-1">Please wait, do not close this window.</p>
              </div>
            </div>
          )}

          {/* Step: OTP entry (mobile money providers that need OTP) */}
          {step === "otp" && (
            <div className="space-y-4">
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
                An OTP has been sent to your phone. Enter it below to confirm the payment.
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="otp">OTP Code</Label>
                <Input
                  id="otp" type="text" inputMode="numeric" pattern="[0-9]*"
                  placeholder="123456" value={otp} onChange={e => setOtp(e.target.value)}
                  maxLength={8}
                />
              </div>
              <Button className="w-full" onClick={handleOtpSubmit} disabled={!otp}>
                Confirm Payment
              </Button>
            </div>
          )}

          {/* Step: Waiting for mobile money approval on user's phone */}
          {step === "pending_mobile" && (
            <div className="py-8 flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
                <Smartphone className="w-8 h-8 text-green-700" />
              </div>
              <div>
                <p className="font-semibold">Check your phone</p>
                <p className="text-sm text-muted-foreground mt-1">
                  An M-Pesa prompt has been sent to <strong>{phone}</strong>.<br />
                  Enter your M-Pesa PIN to complete the payment.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Waiting for confirmation…
              </div>
              <Button variant="outline" size="sm" className="mt-2" onClick={() => {
                stopPolling(); setOpen(false);
                toast({ title: "You can close this — we'll update once payment is confirmed." });
              }}>
                Close and wait
              </Button>
            </div>
          )}

          {/* Step: Success */}
          {step === "success" && (
            <div className="py-8 flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-green-700" />
              </div>
              <div>
                <p className="font-semibold text-lg">Payment confirmed!</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Your contribution of {formatCurrency(amount, currency)} has been received.
                </p>
              </div>
              <Button onClick={() => setOpen(false)}>Done</Button>
            </div>
          )}

          {/* Step: Error */}
          {step === "error" && (
            <div className="py-6 space-y-4">
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center">
                  <XCircle className="w-7 h-7 text-destructive" />
                </div>
                <p className="font-semibold">Payment failed</p>
                <p className="text-sm text-muted-foreground">{errorMsg}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>Cancel</Button>
                <Button className="flex-1" onClick={() => { setStep("choose"); setErrorMsg(""); }}>Try again</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
