import { Router } from "express";
import { db } from "@workspace/db";
import {
  cyclesTable, contributionsTable, membersTable, chamasTable,
  disbursementsTable, usersTable, activityLogsTable, notificationsTable,
} from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router({ mergeParams: true });

const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY ?? "";

function paystackHeaders() {
  return { Authorization: `Bearer ${PAYSTACK_SECRET}`, "Content-Type": "application/json" };
}

function safeUser(u: typeof usersTable.$inferSelect) {
  const { passwordHash: _, ...rest } = u;
  return { ...rest, avatarUrl: rest.avatarUrl ?? null };
}

async function memberWithUser(memberId: number) {
  const m = await db.query.membersTable.findFirst({ where: eq(membersTable.id, memberId) });
  if (!m) return null;
  const u = await db.query.usersTable.findFirst({ where: eq(usersTable.id, m.userId) });
  return { ...m, user: u ? safeUser(u) : null, totalContributed: 0, hasReceivedPayout: false };
}

function cycleRow(c: typeof cyclesTable.$inferSelect) {
  return {
    id: c.id, chamaId: c.chamaId, cycleNumber: c.cycleNumber,
    startDate: c.startDate, endDate: c.endDate, status: c.status,
    targetAmount: parseFloat(c.targetAmount), collectedAmount: parseFloat(c.collectedAmount),
    disbursedTo: c.disbursedTo ?? null,
    paymentDay: c.paymentDay ?? null,
  };
}

function contribRow(c: typeof contributionsTable.$inferSelect, member: any) {
  return {
    id: c.id, chamaId: c.chamaId, cycleId: c.cycleId, memberId: c.memberId,
    amount: parseFloat(c.amount), currency: c.currency, status: c.status,
    paystackRef: c.paystackRef ?? null, paidAt: c.paidAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(), member,
  };
}

function disbRow(d: typeof disbursementsTable.$inferSelect, member: any) {
  return {
    id: d.id, chamaId: d.chamaId, cycleId: d.cycleId, memberId: d.memberId,
    amount: parseFloat(d.amount), currency: d.currency, status: d.status,
    notes: d.notes ?? null, disbursedAt: d.disbursedAt?.toISOString() ?? null,
    createdAt: d.createdAt.toISOString(), member,
  };
}

// ── Cycles ───────────────────────────────────────────────────────────────────

router.get("/cycles", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const rows = await db.query.cyclesTable.findMany({ where: eq(cyclesTable.chamaId, chamaId) });
    res.json(rows.map(cycleRow));
  } catch (err) { logger.error({ err }, "listCycles"); res.status(500).json({ error: "Internal server error" }); }
});

router.post("/cycles", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const chama = await db.query.chamasTable.findFirst({ where: eq(chamasTable.id, chamaId) });
    if (!chama) { res.status(404).json({ error: "Chama not found" }); return; }
    const existingCycles = await db.query.cyclesTable.findMany({ where: eq(cyclesTable.chamaId, chamaId) });
    const members = await db.query.membersTable.findMany({ where: and(eq(membersTable.chamaId, chamaId), eq(membersTable.status, "active")) });
    const targetAmount = parseFloat(chama.contributionAmount) * members.length;
    const paymentDay = req.body.paymentDay != null ? parseInt(String(req.body.paymentDay)) : null;
    const [cycle] = await db.insert(cyclesTable).values({
      chamaId, cycleNumber: existingCycles.length + 1,
      startDate: req.body.startDate, endDate: req.body.endDate, status: "upcoming",
      targetAmount: String(targetAmount),
      paymentDay: paymentDay ?? undefined,
    }).returning();
    await db.update(chamasTable).set({ currentCycle: cycle.cycleNumber }).where(eq(chamasTable.id, chamaId));
    res.status(201).json(cycleRow(cycle));
  } catch (err) { logger.error({ err }, "createCycle"); res.status(500).json({ error: "Internal server error" }); }
});

router.get("/cycles/:cycleId", requireAuth, async (req, res) => {
  try {
    const cycle = await db.query.cyclesTable.findFirst({ where: eq(cyclesTable.id, parseInt(String(req.params.cycleId))) });
    if (!cycle) { res.status(404).json({ error: "Not found" }); return; }
    res.json(cycleRow(cycle));
  } catch (err) { logger.error({ err }, "getCycle"); res.status(500).json({ error: "Internal server error" }); }
});

// ── Contributions ─────────────────────────────────────────────────────────────

router.get("/contributions", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const rows = await db.query.contributionsTable.findMany({ where: eq(contributionsTable.chamaId, chamaId) });
    const result = await Promise.all(rows.map(async c => contribRow(c, await memberWithUser(c.memberId))));
    res.json(result);
  } catch (err) { logger.error({ err }, "getChamaContributions"); res.status(500).json({ error: "Internal server error" }); }
});

/**
 * Initiate a contribution payment.
 *
 * Body:
 *   cycleId         — required
 *   callbackUrl     — where Paystack redirects after card/bank payment
 *   channel         — "card" | "mobile_money" (default: "card")
 *   phone           — required when channel = "mobile_money" (format: 07XXXXXXXX or 254XXXXXXXXX)
 *   consentToRecurring — boolean; if true, saves payment details for automatic future charges
 */
router.post("/contributions/initiate", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const { cycleId, callbackUrl, channel = "card", phone, consentToRecurring } = req.body;

    const chama = await db.query.chamasTable.findFirst({ where: eq(chamasTable.id, chamaId) });
    const member = await db.query.membersTable.findFirst({
      where: and(eq(membersTable.chamaId, chamaId), eq(membersTable.userId, req.user!.userId)),
    });
    if (!chama || !member) { res.status(404).json({ error: "Not found" }); return; }

    const user = await db.query.usersTable.findFirst({ where: eq(usersTable.id, req.user!.userId) });
    if (!user) { res.status(404).json({ error: "User not found" }); return; }

    if (!PAYSTACK_SECRET) {
      res.status(400).json({ error: "Paystack not configured. Add PAYSTACK_SECRET_KEY to environment." });
      return;
    }

    const amountKobo = Math.round(parseFloat(chama.contributionAmount) * 100);
    const metadata = { chamaId, cycleId, memberId: member.id, channel, consentToRecurring: !!consentToRecurring };

    let paystackRef: string;
    let responsePayload: Record<string, unknown>;

    if (channel === "mobile_money") {
      // Normalize phone: strip leading 0 or country code, add 254 prefix for Kenya
      const rawPhone = String(phone ?? "").replace(/\s/g, "");
      const normalizedPhone = rawPhone.startsWith("254")
        ? rawPhone
        : rawPhone.startsWith("0")
          ? `254${rawPhone.slice(1)}`
          : rawPhone;

      if (!normalizedPhone || normalizedPhone.length < 9) {
        res.status(400).json({ error: "A valid mobile phone number is required for mobile money payment." });
        return;
      }

      const chargeBody: Record<string, unknown> = {
        email: user.email,
        amount: amountKobo,
        currency: chama.currency,
        mobile_money: { phone: normalizedPhone, provider: "mpesa" },
        metadata,
      };

      const chargeRes = await fetch("https://api.paystack.co/charge", {
        method: "POST",
        headers: paystackHeaders(),
        body: JSON.stringify(chargeBody),
      });
      const chargeData = await chargeRes.json() as any;

      if (!chargeData.status) {
        res.status(400).json({ error: `Mobile money error: ${chargeData.message}` }); return;
      }

      paystackRef = chargeData.data.reference;

      // Save payment details for recurring if consent given
      if (consentToRecurring) {
        await db.update(membersTable)
          .set({ paymentChannel: "mobile_money", paymentPhone: normalizedPhone })
          .where(eq(membersTable.id, member.id));
      }

      // Record pending contribution
      await db.insert(contributionsTable).values({
        chamaId, cycleId, memberId: member.id, amount: chama.contributionAmount,
        currency: chama.currency, status: "pending", paystackRef,
      });

      responsePayload = {
        type: "mobile_money",
        reference: paystackRef,
        status: chargeData.data.status,
        // "send_otp" means user must enter OTP; "pay_offline" means approve on phone
        requiresOtp: chargeData.data.status === "send_otp",
        displayText: chargeData.data.status === "send_otp"
          ? "Enter the OTP sent to your phone to complete payment."
          : "An M-Pesa prompt has been sent to your phone. Approve it to complete payment.",
      };

    } else {
      // Card / Bank Transfer — standard Paystack initialize + redirect
      const channels = channel === "bank_transfer"
        ? ["bank_transfer"]
        : ["card", "bank_transfer"];

      const initBody: Record<string, unknown> = {
        email: user.email,
        amount: amountKobo,
        currency: chama.currency,
        callback_url: callbackUrl,
        channels,
        metadata,
      };

      // Pass subaccount if chama has one (splits payment)
      if (chama.paystackSubaccountCode) {
        initBody.subaccount = chama.paystackSubaccountCode;
      }

      const initRes = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: paystackHeaders(),
        body: JSON.stringify(initBody),
      });
      const initData = await initRes.json() as any;
      if (!initData.status) {
        res.status(400).json({ error: `Paystack error: ${initData.message}` }); return;
      }

      paystackRef = initData.data.reference;

      // Save payment channel preference if consent given
      if (consentToRecurring) {
        await db.update(membersTable)
          .set({ paymentChannel: channel })
          .where(eq(membersTable.id, member.id));
      }

      // Record pending contribution
      await db.insert(contributionsTable).values({
        chamaId, cycleId, memberId: member.id, amount: chama.contributionAmount,
        currency: chama.currency, status: "pending", paystackRef,
      });

      responsePayload = {
        type: "redirect",
        authorizationUrl: initData.data.authorization_url,
        reference: paystackRef,
        accessCode: initData.data.access_code,
      };
    }

    res.json(responsePayload);
  } catch (err) { logger.error({ err }, "initiateContribution"); res.status(500).json({ error: "Internal server error" }); }
});

/**
 * Submit OTP for mobile money payment (when Paystack returns status "send_otp").
 */
router.post("/contributions/submit-otp", requireAuth, async (req, res) => {
  try {
    const { reference, otp } = req.body;
    if (!reference || !otp) {
      res.status(400).json({ error: "reference and otp are required" }); return;
    }
    if (!PAYSTACK_SECRET) {
      res.status(400).json({ error: "Paystack not configured." }); return;
    }

    const otpRes = await fetch("https://api.paystack.co/charge/submit_otp", {
      method: "POST",
      headers: paystackHeaders(),
      body: JSON.stringify({ reference, otp }),
    });
    const otpData = await otpRes.json() as any;

    if (!otpData.status) {
      res.status(400).json({ error: `OTP error: ${otpData.message}` }); return;
    }

    res.json({
      status: otpData.data.status,
      reference,
      success: otpData.data.status === "success",
    });
  } catch (err) { logger.error({ err }, "submitOtp"); res.status(500).json({ error: "Internal server error" }); }
});

// ── Disbursements ─────────────────────────────────────────────────────────────

router.get("/disbursements", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const rows = await db.query.disbursementsTable.findMany({ where: eq(disbursementsTable.chamaId, chamaId) });
    const result = await Promise.all(rows.map(async d => disbRow(d, await memberWithUser(d.memberId))));
    res.json(result);
  } catch (err) { logger.error({ err }, "listDisbursements"); res.status(500).json({ error: "Internal server error" }); }
});

router.post("/disbursements", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const { cycleId, memberId, amount, notes } = req.body;
    const chama = await db.query.chamasTable.findFirst({ where: eq(chamasTable.id, chamaId) });
    const [disb] = await db.insert(disbursementsTable).values({
      chamaId, cycleId, memberId, amount: String(amount), currency: chama?.currency ?? "KES",
      status: "completed", notes: notes ?? null, disbursedAt: new Date(),
    }).returning();
    await db.insert(activityLogsTable).values({ chamaId, type: "payout_made", description: `Disbursement of ${chama?.currency} ${amount} made` });
    res.status(201).json(disbRow(disb, await memberWithUser(disb.memberId)));
  } catch (err) { logger.error({ err }, "createDisbursement"); res.status(500).json({ error: "Internal server error" }); }
});

export default router;

// ── Verify (global route, no chamaId param) ───────────────────────────────────

export const contributionVerifyRouter = Router();

contributionVerifyRouter.get("/verify/:reference", requireAuth, async (req, res) => {
  try {
    const reference = String(req.params.reference);
    const contrib = await db.query.contributionsTable.findFirst({ where: eq(contributionsTable.paystackRef, reference) });
    if (!contrib) { res.status(404).json({ error: "Contribution not found" }); return; }

    if (PAYSTACK_SECRET) {
      const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
        headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` },
      });
      const data = await verifyRes.json() as any;

      if (data.status && data.data.status === "success") {
        const [updated] = await db.update(contributionsTable)
          .set({ status: "paid", paidAt: new Date() })
          .where(eq(contributionsTable.id, contrib.id))
          .returning();

        // Update cycle collected amount
        await db.update(cyclesTable)
          .set({ collectedAmount: String(parseFloat(updated.amount)) })
          .where(eq(cyclesTable.id, contrib.cycleId));

        // Store Paystack authorization code for recurring card payments
        const auth = data.data.authorization;
        if (auth?.reusable && auth.authorization_code) {
          await db.update(membersTable)
            .set({ paystackAuthCode: auth.authorization_code })
            .where(eq(membersTable.id, contrib.memberId));
        }

        // Notify the member
        const member = await db.query.membersTable.findFirst({ where: eq(membersTable.id, contrib.memberId) });
        if (member) {
          await db.insert(notificationsTable).values({
            userId: member.userId,
            chamaId: contrib.chamaId,
            type: "payment_received",
            title: "Payment confirmed",
            message: `Your contribution of ${updated.currency} ${parseFloat(updated.amount).toLocaleString()} has been received.`,
          });
        }

        await db.insert(activityLogsTable).values({
          chamaId: contrib.chamaId,
          type: "payment_received",
          description: `Payment of ${updated.currency} ${parseFloat(updated.amount)} received`,
        });

        const memberFull = await memberWithUser(updated.memberId);
        res.json(contribRow(updated, memberFull));
        return;
      }
    }

    const memberFull = await memberWithUser(contrib.memberId);
    res.json(contribRow(contrib, memberFull));
  } catch (err) { logger.error({ err }, "verifyContribution"); res.status(500).json({ error: "Internal server error" }); }
});

/**
 * Check status of a mobile money charge by reference (polling endpoint).
 */
contributionVerifyRouter.get("/check/:reference", requireAuth, async (req, res) => {
  try {
    const reference = String(req.params.reference);
    if (!PAYSTACK_SECRET) { res.status(400).json({ error: "Paystack not configured." }); return; }

    const checkRes = await fetch(`https://api.paystack.co/charge/${reference}`, {
      headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` },
    });
    const data = await checkRes.json() as any;

    if (!data.status) { res.status(400).json({ error: data.message }); return; }

    const paystackStatus = data.data.status as string;
    const success = paystackStatus === "success";

    if (success) {
      // Mark contribution paid
      const contrib = await db.query.contributionsTable.findFirst({ where: eq(contributionsTable.paystackRef, reference) });
      if (contrib && contrib.status !== "paid") {
        const [updated] = await db.update(contributionsTable)
          .set({ status: "paid", paidAt: new Date() })
          .where(eq(contributionsTable.id, contrib.id))
          .returning();

        await db.update(cyclesTable)
          .set({ collectedAmount: String(parseFloat(updated.amount)) })
          .where(eq(cyclesTable.id, contrib.cycleId));

        const member = await db.query.membersTable.findFirst({ where: eq(membersTable.id, contrib.memberId) });
        if (member) {
          await db.insert(notificationsTable).values({
            userId: member.userId,
            chamaId: contrib.chamaId,
            type: "payment_received",
            title: "Payment confirmed",
            message: `Your M-Pesa contribution of ${updated.currency} ${parseFloat(updated.amount).toLocaleString()} has been confirmed.`,
          });
        }

        await db.insert(activityLogsTable).values({
          chamaId: contrib.chamaId,
          type: "payment_received",
          description: `Mobile money payment of ${contrib.currency} ${parseFloat(contrib.amount)} received`,
        });
      }
    }

    res.json({ status: paystackStatus, success, requiresOtp: paystackStatus === "send_otp" });
  } catch (err) { logger.error({ err }, "checkCharge"); res.status(500).json({ error: "Internal server error" }); }
});
