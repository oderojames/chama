/**
 * Paystack integration — subaccount creation and bank list.
 *
 * Secret key is read from process.env.PAYSTACK_SECRET_KEY.
 * Store the key in Replit Secrets (never in code or .env files).
 *
 * Platform fee: set PAYSTACK_PLATFORM_FEE_PERCENT env var (e.g. "2" for 2%).
 * Defaults to 0 if not set.
 */

const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY ?? "";

/** Percentage of each transaction kept as platform fee (0–100). */
export const PLATFORM_FEE_PERCENT = parseFloat(
  process.env.PAYSTACK_PLATFORM_FEE_PERCENT ?? "0",
);

export interface PaystackSubaccount {
  subaccount_code: string;
  id: number;
  business_name: string;
  account_number: string;
  settlement_bank: string;
  [key: string]: unknown;
}

export interface PaystackBank {
  id: number;
  name: string;
  code: string;
  country: string;
  currency: string;
}

function authHeaders() {
  return {
    Authorization: `Bearer ${PAYSTACK_SECRET}`,
    "Content-Type": "application/json",
  };
}

/**
 * Fetch the list of banks supported by Paystack for a given country.
 * country defaults to "ghana" — use lowercase country name.
 */
export async function listBanks(country = "ghana"): Promise<PaystackBank[]> {
  if (!PAYSTACK_SECRET) {
    throw new Error("PAYSTACK_SECRET_KEY is not configured.");
  }

  const res = await fetch(
    `https://api.paystack.co/bank?country=${encodeURIComponent(country)}&perPage=100&use_cursor=false`,
    { headers: authHeaders() },
  );

  const data = (await res.json()) as {
    status: boolean;
    message: string;
    data: PaystackBank[];
  };

  if (!data.status) {
    throw new Error(`Failed to fetch banks: ${data.message}`);
  }

  return data.data;
}

/**
 * Call Paystack POST /subaccount to register a bank account as a subaccount.
 * percentageCharge is the platform owner's cut (0–100).
 * Throws an Error with a human-readable message on failure.
 */
export async function createSubaccount(params: {
  businessName: string;
  settlementBank: string;  // bank code, e.g. "030"
  accountNumber: string;
  percentageCharge?: number;
}): Promise<PaystackSubaccount> {
  if (!PAYSTACK_SECRET) {
    throw new Error(
      "PAYSTACK_SECRET_KEY is not configured. Add it to Replit Secrets.",
    );
  }

  const res = await fetch("https://api.paystack.co/subaccount", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      business_name: params.businessName,
      settlement_bank: params.settlementBank,
      account_number: params.accountNumber,
      percentage_charge: params.percentageCharge ?? PLATFORM_FEE_PERCENT,
    }),
  });

  const data = (await res.json()) as {
    status: boolean;
    message: string;
    data: PaystackSubaccount;
  };

  if (!data.status) {
    throw new Error(`Payment setup failed: ${data.message}`);
  }

  return data.data;
}
