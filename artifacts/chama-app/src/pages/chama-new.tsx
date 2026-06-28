import { useState } from "react";
import { useLocation } from "wouter";
import { useCreateChama, getListChamasQueryKey } from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import Layout from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Smartphone, Building2, ChevronsUpDown, Check } from "lucide-react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const COUNTRIES = [
  "Kenya", "Uganda", "Tanzania", "Rwanda", "Ethiopia", "Nigeria",
  "Ghana", "South Africa", "Zambia", "Zimbabwe",
];

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const MONTH_DAYS = Array.from({ length: 28 }, (_, i) => {
  const n = i + 1;
  const suffix = n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th";
  return { value: String(n), label: `${n}${suffix} of every month` };
});

const CURRENCIES = [
  { value: "KES", label: "KES – Kenyan Shilling" },
  { value: "UGX", label: "UGX – Ugandan Shilling" },
  { value: "TZS", label: "TZS – Tanzanian Shilling" },
  { value: "RWF", label: "RWF – Rwandan Franc" },
  { value: "NGN", label: "NGN – Nigerian Naira" },
  { value: "GHS", label: "GHS – Ghanaian Cedi" },
  { value: "ZAR", label: "ZAR – South African Rand" },
  { value: "USD", label: "USD – US Dollar" },
];

const COUNTRY_TO_PAYSTACK_COUNTRY: Record<string, string> = {
  Ghana: "ghana",
  Nigeria: "nigeria",
  "South Africa": "south africa",
  Kenya: "kenya",
};

type PaymentMethod = "mpesa" | "bank";

interface Bank {
  code: string;
  name: string;
  currency: string;
}

function useBanks(country: string) {
  const paystackCountry = COUNTRY_TO_PAYSTACK_COUNTRY[country];
  return useQuery<Bank[]>({
    queryKey: ["banks", paystackCountry],
    queryFn: async () => {
      if (!paystackCountry) return [];
      const res = await fetch(`/api/banks?country=${encodeURIComponent(paystackCountry)}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("chama_token") ?? ""}`,
        },
      });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!paystackCountry,
    staleTime: 10 * 60 * 1000,
  });
}

export default function ChamaNewPage() {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const createChama = useCreateChama();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("mpesa");
  const [bankOpen, setBankOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    contributionAmount: "",
    frequency: "monthly",
    currency: "KES",
    maxMembers: "12",
    startDate: "",
    country: "Kenya",
    meetingDay: "",
    paymentDeadline: "",
    penaltyAmount: "0",
    penaltyRules: "",
    mpesaNumber: "",
    bankAccountNumber: "",
    bankCode: "",
    bankName: "",
  });
  const [error, setError] = useState("");

  const { data: banks = [], isLoading: banksLoading } = useBanks(form.country);
  const bankSupportedCountry = !!COUNTRY_TO_PAYSTACK_COUNTRY[form.country];

  function update(k: string) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [k]: e.target.value }));
  }

  function handleFrequencyChange(v: string) {
    setForm(f => ({ ...f, frequency: v, paymentDeadline: "" }));
  }

  function handleCountryChange(v: string) {
    setForm(f => ({ ...f, country: v, bankCode: "", bankName: "" }));
  }

  function handleBankSelect(bank: Bank) {
    setForm(f => ({ ...f, bankCode: bank.code, bankName: bank.name }));
    setBankOpen(false);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (paymentMethod === "mpesa" && !form.mpesaNumber.trim()) {
      setError("M-Pesa number is required.");
      return;
    }
    if (paymentMethod === "bank") {
      if (!form.bankAccountNumber.trim()) {
        setError("Bank account number is required.");
        return;
      }
      if (!form.bankCode) {
        setError("Please select a bank.");
        return;
      }
    }

    createChama.mutate({
      data: {
        name: form.name,
        description: form.description,
        contributionAmount: parseFloat(form.contributionAmount),
        frequency: form.frequency as "daily" | "weekly" | "biweekly" | "monthly",
        currency: form.currency,
        maxMembers: parseInt(form.maxMembers),
        startDate: form.startDate || undefined,
        country: form.country,
        meetingDay: form.meetingDay || undefined,
        paymentDeadline: form.paymentDeadline || undefined,
        penaltyAmount: parseFloat(form.penaltyAmount) || 0,
        penaltyRules: form.penaltyRules || undefined,
        mpesaNumber: paymentMethod === "mpesa" ? form.mpesaNumber : undefined,
        bankAccountNumber: paymentMethod === "bank" ? form.bankAccountNumber : undefined,
        bankName: paymentMethod === "bank" ? form.bankCode : undefined,
      }
    }, {
      onSuccess: (chama) => {
        qc.invalidateQueries({ queryKey: getListChamasQueryKey() });
        navigate(`/chamas/${chama.id}`);
      },
      onError: (err: any) => setError(err?.data?.error ?? "Failed to create chama"),
    });
  }

  const showWeeklyDeadline = form.frequency === "weekly" || form.frequency === "biweekly";
  const showMonthlyDeadline = form.frequency === "monthly";

  return (
    <Layout>
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/dashboard"><ArrowLeft className="w-4 h-4" /></Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold">Create New Chama</h1>
            <p className="text-sm text-muted-foreground">Set up your savings group</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Info */}
          <Card>
            <CardContent className="pt-6 space-y-5">
              <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">Basic Information</h2>

              <div className="space-y-1.5">
                <Label htmlFor="name">Chama Name <span className="text-destructive">*</span></Label>
                <Input id="name" value={form.name} onChange={update("name")} placeholder="e.g. Nairobi Women's Group" required />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" value={form.description} onChange={update("description")} placeholder="What is this chama about?" rows={3} />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Country <span className="text-destructive">*</span></Label>
                  <Select value={form.country} onValueChange={handleCountryChange}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {COUNTRIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Meeting Day <span className="text-muted-foreground text-xs">(optional)</span></Label>
                  <Select value={form.meetingDay} onValueChange={v => setForm(f => ({ ...f, meetingDay: v === "_none" ? "" : v }))}>
                    <SelectTrigger><SelectValue placeholder="Not set" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_none">Not set</SelectItem>
                      {WEEKDAYS.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Contribution Settings */}
          <Card>
            <CardContent className="pt-6 space-y-5">
              <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">Contribution Settings</h2>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="amount">Contribution Amount <span className="text-destructive">*</span></Label>
                  <Input id="amount" type="number" min="1" step="any" value={form.contributionAmount} onChange={update("contributionAmount")} placeholder="e.g. 5000" required />
                </div>
                <div className="space-y-1.5">
                  <Label>Currency <span className="text-destructive">*</span></Label>
                  <Select value={form.currency} onValueChange={v => setForm(f => ({ ...f, currency: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CURRENCIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Contribution Frequency <span className="text-destructive">*</span></Label>
                  <Select value={form.frequency} onValueChange={handleFrequencyChange}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="biweekly">Bi-weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="maxMembers">Maximum Members <span className="text-destructive">*</span></Label>
                  <Input id="maxMembers" type="number" min="2" max="200" value={form.maxMembers} onChange={update("maxMembers")} required />
                </div>
              </div>

              {showMonthlyDeadline && (
                <div className="space-y-1.5">
                  <Label>Payment Deadline <span className="text-destructive">*</span></Label>
                  <Select value={form.paymentDeadline} onValueChange={v => setForm(f => ({ ...f, paymentDeadline: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select day of the month" /></SelectTrigger>
                    <SelectContent>
                      {MONTH_DAYS.map(d => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">Members must pay by this date each month</p>
                </div>
              )}

              {showWeeklyDeadline && (
                <div className="space-y-1.5">
                  <Label>Payment Due Day <span className="text-destructive">*</span></Label>
                  <Select value={form.paymentDeadline} onValueChange={v => setForm(f => ({ ...f, paymentDeadline: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select day of the week" /></SelectTrigger>
                    <SelectContent>
                      {WEEKDAYS.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">Members must pay by this day each week</p>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="startDate">Start Date <span className="text-muted-foreground text-xs">(optional)</span></Label>
                <Input id="startDate" type="date" value={form.startDate} onChange={update("startDate")} />
              </div>
            </CardContent>
          </Card>

          {/* Payment Method — required */}
          <Card>
            <CardContent className="pt-6 space-y-5">
              <div>
                <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                  Where Members Send Payments <span className="text-destructive normal-case font-normal text-xs">* required</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  All member contributions will be sent directly to this account.
                </p>
              </div>

              {/* Method toggle */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("mpesa")}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg border-2 px-4 py-3 text-left transition-colors",
                    paymentMethod === "mpesa"
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-border text-muted-foreground hover:border-muted-foreground/40"
                  )}
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <div>
                    <p className="text-sm font-medium leading-none">M-Pesa</p>
                    <p className="text-xs mt-0.5 opacity-70">Mobile money</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod("bank")}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg border-2 px-4 py-3 text-left transition-colors",
                    paymentMethod === "bank"
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-border text-muted-foreground hover:border-muted-foreground/40"
                  )}
                >
                  <Building2 className="w-4 h-4 shrink-0" />
                  <div>
                    <p className="text-sm font-medium leading-none">Bank Account</p>
                    <p className="text-xs mt-0.5 opacity-70">Direct to bank</p>
                  </div>
                </button>
              </div>

              {/* M-Pesa fields */}
              {paymentMethod === "mpesa" && (
                <div className="space-y-1.5">
                  <Label htmlFor="mpesaNumber">
                    M-Pesa Number <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="mpesaNumber"
                    value={form.mpesaNumber}
                    onChange={update("mpesaNumber")}
                    placeholder="e.g. 0712345678"
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Members will send their contributions to this M-Pesa number. Make sure it belongs to a trusted chama official.
                  </p>
                </div>
              )}

              {/* Bank fields */}
              {paymentMethod === "bank" && (
                <div className="space-y-4">
                  {!bankSupportedCountry && (
                    <p className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                      Bank account payments are currently supported for Ghana, Nigeria, South Africa, and Kenya. Switch the country above to use this option.
                    </p>
                  )}

                  {bankSupportedCountry && (
                    <>
                      <div className="space-y-1.5">
                        <Label htmlFor="bankAccountNumber">
                          Account Number <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="bankAccountNumber"
                          value={form.bankAccountNumber}
                          onChange={update("bankAccountNumber")}
                          placeholder="e.g. 0123456789"
                          required
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label>
                          Bank <span className="text-destructive">*</span>
                        </Label>
                        <Popover open={bankOpen} onOpenChange={setBankOpen}>
                          <PopoverTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              role="combobox"
                              aria-expanded={bankOpen}
                              className="w-full justify-between font-normal"
                            >
                              {form.bankName || (banksLoading ? "Loading banks…" : "Select bank…")}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-full p-0" align="start">
                            <Command>
                              <CommandInput placeholder="Search banks…" />
                              <CommandList>
                                <CommandEmpty>No bank found.</CommandEmpty>
                                <CommandGroup>
                                  {banks.map(bank => (
                                    <CommandItem
                                      key={bank.code}
                                      value={bank.name}
                                      onSelect={() => handleBankSelect(bank)}
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          form.bankCode === bank.code ? "opacity-100" : "opacity-0"
                                        )}
                                      />
                                      {bank.name}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <p className="text-xs text-muted-foreground">
                          Member contributions will be deposited directly into this bank account.
                        </p>
                      </div>
                    </>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Penalty Rules */}
          <Card>
            <CardContent className="pt-6 space-y-5">
              <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">Penalty Rules</h2>

              <div className="space-y-1.5">
                <Label htmlFor="penaltyAmount">Penalty Amount (late payment fee)</Label>
                <Input
                  id="penaltyAmount"
                  type="number"
                  min="0"
                  step="any"
                  value={form.penaltyAmount}
                  onChange={update("penaltyAmount")}
                  placeholder="e.g. 200"
                />
                <p className="text-xs text-muted-foreground">Amount charged for late contributions. Set to 0 for no penalty.</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="penaltyRules">Penalty Rules Description</Label>
                <Textarea
                  id="penaltyRules"
                  value={form.penaltyRules}
                  onChange={update("penaltyRules")}
                  placeholder="e.g. Late payments incur a 200 KES penalty after 3 days."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>

          {error && (
            <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">{error}</p>
          )}

          <Button type="submit" className="w-full" disabled={createChama.isPending}>
            {createChama.isPending ? "Creating…" : "Create Chama"}
          </Button>
        </form>
      </div>
    </Layout>
  );
}
