/**
 * Paystack integration — subaccount creation.
 *
 * Secret key is read from process.env.PAYSTACK_SECRET_KEY.
 * Store the key in Replit Secrets (never in code or .env files).
 * The secret is set at: Replit workspace → Secrets tab → PAYSTACK_SECRET_KEY.
 */

const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY ?? "";

export interface PaystackSubaccount {
  subaccount_code: string;
  id: number;
  business_name: string;
  account_number: string;
  settlement_bank: string;
  [key: string]: unknown;
}

/**
 * Call Paystack POST /subaccount to register a bank account as a subaccount.
 * Throws an Error with a human-readable message on failure.
 */
export async function createSubaccount(params: {
  businessName: string;
  settlementBank: string;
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
    headers: {
      Authorization: `Bearer ${PAYSTACK_SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      business_name: params.businessName,
      settlement_bank: params.settlementBank,
      account_number: params.accountNumber,
      percentage_charge: params.percentageCharge ?? 0,
    }),
  });

  const data = (await res.json()) as {
    status: boolean;
    message: string;
    data: PaystackSubaccount;
  };

  if (!data.status) {
    throw new Error(`Paystack error: ${data.message}`);
  }

  return data.data;
}
