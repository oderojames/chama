import { Router } from "express";
import { db } from "@workspace/db";
import {
  chamasTable, membersTable, activityLogsTable, cyclesTable,
  contributionsTable, chamaSettingsTable
} from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";
import { randomBytes } from "crypto";
import { createSubaccount, findMobileMoneyBankCode } from "../lib/paystack";

const router = Router();

function generateInviteCode(): string {
  return randomBytes(4).toString("hex").toUpperCase();
}

function chamaRow(c: typeof chamasTable.$inferSelect, memberCount = 0) {
  return {
    id: c.id, name: c.name, description: c.description,
    contributionAmount: parseFloat(c.contributionAmount),
    frequency: c.frequency, currency: c.currency, status: c.status,
    maxMembers: c.maxMembers, currentCycle: c.currentCycle,
    startDate: c.startDate ?? null, creatorId: c.creatorId,
    country: c.country, meetingDay: c.meetingDay ?? null,
    penaltyAmount: parseFloat(c.penaltyAmount), penaltyRules: c.penaltyRules,
    bankAccountNumber: c.bankAccountNumber ?? null,
    bankName: c.bankName ?? null,
    paystackSubaccountCode: c.paystackSubaccountCode ?? null,
    mpesaNumber: c.mpesaNumber ?? null,
    inviteCode: c.inviteCode,
    memberCount, createdAt: c.createdAt.toISOString(),
  };
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const rows = await db
      .select({ chama: chamasTable, memberCount: sql<number>`count(${membersTable.id})` })
      .from(membersTable)
      .innerJoin(chamasTable, eq(membersTable.chamaId, chamasTable.id))
      .where(and(eq(membersTable.userId, req.user!.userId), eq(membersTable.status, "active")))
      .groupBy(chamasTable.id);
    res.json(rows.map(r => chamaRow(r.chama, Number(r.memberCount))));
  } catch (err) { logger.error({ err }, "listChamas"); res.status(500).json({ error: "Internal server error" }); }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const {
      name, description, contributionAmount, frequency, currency,
      maxMembers, startDate, country, meetingDay, penaltyAmount, penaltyRules,
      bankAccountNumber, bankName, mpesaNumber,
    } = req.body;

    // Require at least one payment method: bank account OR M-Pesa number.
    const hasBankDetails = bankAccountNumber && bankName;
    const hasMpesa = !!mpesaNumber;
    if (!hasBankDetails && !hasMpesa) {
      res.status(400).json({
        error: "A payment method is required. Provide either a bank account (account number + bank code) or an M-Pesa number.",
      });
      return;
    }

    // Create a payment subaccount for both bank and M-Pesa payment methods.
    let paystackSubaccountCode: string | null = null;

    if (hasBankDetails) {
      // Bank account — hard fail if subaccount creation fails (invalid details)
      try {
        const subaccount = await createSubaccount({
          businessName: name,
          settlementBank: bankName,
          accountNumber: bankAccountNumber,
        });
        paystackSubaccountCode = subaccount.subaccount_code;
        logger.info({ paystackSubaccountCode }, "Bank subaccount created");
      } catch (err: any) {
        logger.error({ err }, "Bank subaccount creation failed");
        res.status(400).json({ error: err.message ?? "Payment setup failed. Please check your bank details and try again." });
        return;
      }
    } else if (hasMpesa) {
      // M-Pesa — soft fail: log and continue if mobile money isn't supported in this country
      try {
        const mobileMoneyCode = await findMobileMoneyBankCode(country ?? "Kenya");
        if (mobileMoneyCode) {
          const subaccount = await createSubaccount({
            businessName: name,
            settlementBank: mobileMoneyCode,
            accountNumber: mpesaNumber,
          });
          paystackSubaccountCode = subaccount.subaccount_code;
          logger.info({ paystackSubaccountCode }, "M-Pesa subaccount created");
        } else {
          logger.info({ country }, "No mobile money bank found for country — skipping subaccount");
        }
      } catch (err: any) {
        logger.warn({ err }, "M-Pesa subaccount creation failed — continuing without subaccount");
      }
    }

    let inviteCode = generateInviteCode();
    let attempts = 0;
    while (attempts < 10) {
      const existing = await db.query.chamasTable.findFirst({ where: eq(chamasTable.inviteCode, inviteCode) });
      if (!existing) break;
      inviteCode = generateInviteCode();
      attempts++;
    }

    const [chama] = await db.insert(chamasTable).values({
      name,
      description: description ?? "",
      contributionAmount: String(contributionAmount),
      frequency,
      currency: currency ?? "KES",
      maxMembers,
      startDate: startDate ?? null,
      country: country ?? "Kenya",
      meetingDay: meetingDay ?? null,
      penaltyAmount: String(penaltyAmount ?? 0),
      penaltyRules: penaltyRules ?? "",
      bankAccountNumber: bankAccountNumber ?? null,
      bankName: bankName ?? null,
      paystackSubaccountCode,
      mpesaNumber: mpesaNumber ?? null,
      inviteCode,
      creatorId: req.user!.userId,
      status: "active",
    }).returning();

    await db.insert(membersTable).values({ chamaId: chama.id, userId: req.user!.userId, role: "creator", position: 1 });
    await db.insert(chamaSettingsTable).values({ chamaId: chama.id });
    await db.insert(activityLogsTable).values({ chamaId: chama.id, type: "chama_created", description: `${name} chama was created` });
    res.status(201).json(chamaRow(chama, 1));
  } catch (err) { logger.error({ err }, "createChama"); res.status(500).json({ error: "Internal server error" }); }
});

router.post("/join", requireAuth, async (req, res) => {
  try {
    const { inviteCode } = req.body;
    if (!inviteCode) { res.status(400).json({ error: "inviteCode is required" }); return; }

    const chama = await db.query.chamasTable.findFirst({ where: eq(chamasTable.inviteCode, String(inviteCode).toUpperCase()) });
    if (!chama) { res.status(404).json({ error: "Invalid invite code — no chama found" }); return; }

    const existing = await db.query.membersTable.findFirst({
      where: and(eq(membersTable.chamaId, chama.id), eq(membersTable.userId, req.user!.userId)),
    });
    if (existing) { res.status(409).json({ error: "You are already a member of this chama" }); return; }

    const [{ count: memberCount }] = await db.select({ count: sql<number>`count(*)` })
      .from(membersTable).where(and(eq(membersTable.chamaId, chama.id), eq(membersTable.status, "active")));
    if (Number(memberCount) >= chama.maxMembers) {
      res.status(409).json({ error: "This chama has reached its maximum number of members" }); return;
    }

    const [{ maxPos }] = await db.select({ maxPos: sql<number>`coalesce(max(${membersTable.position}), 0)` })
      .from(membersTable).where(eq(membersTable.chamaId, chama.id));

    await db.insert(membersTable).values({
      chamaId: chama.id, userId: req.user!.userId,
      role: "member", status: "active", position: Number(maxPos) + 1,
    });
    await db.insert(activityLogsTable).values({
      chamaId: chama.id, type: "member_joined",
      description: `A new member joined using an invite code`,
    });

    const [{ count: newCount }] = await db.select({ count: sql<number>`count(*)` })
      .from(membersTable).where(and(eq(membersTable.chamaId, chama.id), eq(membersTable.status, "active")));
    res.status(201).json(chamaRow(chama, Number(newCount)));
  } catch (err) { logger.error({ err }, "joinChama"); res.status(500).json({ error: "Internal server error" }); }
});

router.get("/:chamaId", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const chama = await db.query.chamasTable.findFirst({ where: eq(chamasTable.id, chamaId) });
    if (!chama) { res.status(404).json({ error: "Not found" }); return; }
    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(membersTable).where(and(eq(membersTable.chamaId, chamaId), eq(membersTable.status, "active")));
    res.json(chamaRow(chama, Number(count)));
  } catch (err) { logger.error({ err }, "getChama"); res.status(500).json({ error: "Internal server error" }); }
});

router.patch("/:chamaId", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const { name, description, status, maxMembers, country, meetingDay, penaltyAmount, penaltyRules } = req.body;
    const updates: Partial<typeof chamasTable.$inferInsert> = {};
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (status !== undefined) updates.status = status;
    if (maxMembers !== undefined) updates.maxMembers = maxMembers;
    if (country !== undefined) updates.country = country;
    if (meetingDay !== undefined) updates.meetingDay = meetingDay;
    if (penaltyAmount !== undefined) updates.penaltyAmount = String(penaltyAmount);
    if (penaltyRules !== undefined) updates.penaltyRules = penaltyRules;
    const [updated] = await db.update(chamasTable).set(updates).where(eq(chamasTable.id, chamaId)).returning();
    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(membersTable).where(and(eq(membersTable.chamaId, chamaId), eq(membersTable.status, "active")));
    res.json(chamaRow(updated, Number(count)));
  } catch (err) { logger.error({ err }, "updateChama"); res.status(500).json({ error: "Internal server error" }); }
});

router.delete("/:chamaId", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    // Only the creator/admin can delete
    const member = await db.query.membersTable.findFirst({
      where: and(eq(membersTable.chamaId, chamaId), eq(membersTable.userId, req.user!.userId)),
    });
    if (!member || member.role !== "admin") {
      res.status(403).json({ error: "Only the chama admin can delete it" });
      return;
    }
    await db.delete(chamasTable).where(eq(chamasTable.id, chamaId));
    res.status(204).send();
  } catch (err) { logger.error({ err }, "deleteChama"); res.status(500).json({ error: "Internal server error" }); }
});

router.get("/:chamaId/summary", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const chama = await db.query.chamasTable.findFirst({ where: eq(chamasTable.id, chamaId) });
    if (!chama) { res.status(404).json({ error: "Not found" }); return; }

    const [memberStats] = await db.select({
      active: sql<number>`count(*) filter (where ${membersTable.status} = 'active')`,
    }).from(membersTable).where(eq(membersTable.chamaId, chamaId));

    const [contribStats] = await db.select({
      total: sql<number>`coalesce(sum(${contributionsTable.amount}), 0)`,
      paid: sql<number>`count(*) filter (where ${contributionsTable.status} = 'paid')`,
      pending: sql<number>`count(*) filter (where ${contributionsTable.status} = 'pending')`,
    }).from(contributionsTable).where(eq(contributionsTable.chamaId, chamaId));

    const activeCycle = await db.query.cyclesTable.findFirst({
      where: and(eq(cyclesTable.chamaId, chamaId), eq(cyclesTable.status, "active")),
      orderBy: [desc(cyclesTable.cycleNumber)],
    });

    const recentActivity = await db.query.activityLogsTable.findMany({
      where: eq(activityLogsTable.chamaId, chamaId),
      orderBy: [desc(activityLogsTable.createdAt)],
      limit: 5,
    });

    res.json({
      chamaId, totalCollected: parseFloat(String(contribStats.total)) || 0,
      totalDisbursed: 0,
      activeMemberCount: Number(memberStats.active),
      paidCount: Number(contribStats.paid), pendingCount: Number(contribStats.pending),
      currentCycle: chama.currentCycle,
      nextContributionDate: activeCycle?.endDate ?? null,
      recentActivity: recentActivity.map(a => ({
        id: a.id, type: a.type, description: a.description, createdAt: a.createdAt.toISOString(),
      })),
    });
  } catch (err) { logger.error({ err }, "getChamaSummary"); res.status(500).json({ error: "Internal server error" }); }
});

export default router;
