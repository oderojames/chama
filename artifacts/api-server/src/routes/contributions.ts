import { Router } from "express";
import { db } from "@workspace/db";
import {
  cyclesTable, contributionsTable, membersTable, chamasTable,
  disbursementsTable, usersTable, activityLogsTable
} from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router({ mergeParams: true });

const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY ?? "";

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
    const cycle = await db.query.cyclesTable.findFirst({ where: eq(cyclesTable.id, parseInt(String(parseInt(String(req.params.cycleId))))) });
    if (!cycle) { res.status(404).json({ error: "Not found" }); return; }
    res.json(cycleRow(cycle));
  } catch (err) { logger.error({ err }, "getCycle"); res.status(500).json({ error: "Internal server error" }); }
});

router.get("/contributions", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const rows = await db.query.contributionsTable.findMany({ where: eq(contributionsTable.chamaId, chamaId) });
    const result = await Promise.all(rows.map(async c => contribRow(c, await memberWithUser(c.memberId))));
    res.json(result);
  } catch (err) { logger.error({ err }, "getChamaContributions"); res.status(500).json({ error: "Internal server error" }); }
});

router.post("/contributions/initiate", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const { cycleId, callbackUrl } = req.body;
    const chama = await db.query.chamasTable.findFirst({ where: eq(chamasTable.id, chamaId) });
    const member = await db.query.membersTable.findFirst({ where: and(eq(membersTable.chamaId, chamaId), eq(membersTable.userId, req.user!.userId)) });
    if (!chama || !member) { res.status(404).json({ error: "Not found" }); return; }
    const user = await db.query.usersTable.findFirst({ where: eq(usersTable.id, req.user!.userId) });
    const amountKobo = parseFloat(chama.contributionAmount) * 100;

    if (!PAYSTACK_SECRET) {
      res.status(400).json({ error: "Paystack not configured. Add PAYSTACK_SECRET_KEY to environment." });
      return;
    }

    const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: `Bearer ${PAYSTACK_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email: user!.email, amount: amountKobo, callback_url: callbackUrl, metadata: { chamaId, cycleId, memberId: member.id } }),
    });
    const paystackData = await paystackRes.json() as any;
    if (!paystackData.status) { res.status(400).json({ error: "Paystack error: " + paystackData.message }); return; }

    await db.insert(contributionsTable).values({
      chamaId, cycleId, memberId: member.id, amount: chama.contributionAmount,
      currency: chama.currency, status: "pending", paystackRef: paystackData.data.reference,
    });

    res.json({ authorizationUrl: paystackData.data.authorization_url, reference: paystackData.data.reference, accessCode: paystackData.data.access_code });
  } catch (err) { logger.error({ err }, "initiateContribution"); res.status(500).json({ error: "Internal server error" }); }
});

export const contributionVerifyRouter = Router();
contributionVerifyRouter.get("/verify/:reference", requireAuth, async (req, res) => {
  try {
    const reference = String(req.params.reference);
    const contrib = await db.query.contributionsTable.findFirst({ where: eq(contributionsTable.paystackRef, reference) });
    if (!contrib) { res.status(404).json({ error: "Not found" }); return; }

    if (PAYSTACK_SECRET) {
      const paystackRes = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
        headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` },
      });
      const data = await paystackRes.json() as any;
      if (data.status && data.data.status === "success") {
        const [updated] = await db.update(contributionsTable).set({ status: "paid", paidAt: new Date() }).where(eq(contributionsTable.id, contrib.id)).returning();
        await db.update(cyclesTable).set({ collectedAmount: String(parseFloat(updated.amount)) }).where(eq(cyclesTable.id, contrib.cycleId));
        await db.insert(activityLogsTable).values({ chamaId: contrib.chamaId, type: "payment_received", description: `Payment of ${updated.currency} ${parseFloat(updated.amount)} received` });
        const member = await memberWithUser(updated.memberId);
        res.json(contribRow(updated, member));
        return;
      }
    }
    const member = await memberWithUser(contrib.memberId);
    res.json(contribRow(contrib, member));
  } catch (err) { logger.error({ err }, "verifyContribution"); res.status(500).json({ error: "Internal server error" }); }
});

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
