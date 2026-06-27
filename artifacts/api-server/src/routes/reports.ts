import { Router } from "express";
import { db } from "@workspace/db";
import { contributionsTable, disbursementsTable, membersTable, cyclesTable, usersTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router({ mergeParams: true });

router.get("/overview", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const [totals] = await db.select({
      totalCollected: sql<number>`coalesce(sum(${contributionsTable.amount}) filter (where ${contributionsTable.status} = 'paid'), 0)`,
    }).from(contributionsTable).where(eq(contributionsTable.chamaId, chamaId));

    const [disbTotals] = await db.select({
      totalDisbursed: sql<number>`coalesce(sum(${disbursementsTable.amount}), 0)`,
    }).from(disbursementsTable).where(eq(disbursementsTable.chamaId, chamaId));

    const [memberCount] = await db.select({ count: sql<number>`count(*)` }).from(membersTable).where(and(eq(membersTable.chamaId, chamaId), eq(membersTable.status, "active")));
    const [cycleCount] = await db.select({ count: sql<number>`count(*) filter (where ${cyclesTable.status} = 'completed')` }).from(cyclesTable).where(eq(cyclesTable.chamaId, chamaId));

    const cycles = await db.query.cyclesTable.findMany({ where: eq(cyclesTable.chamaId, chamaId) });
    const cycleBreakdown = await Promise.all(cycles.map(async c => {
      const [stats] = await db.select({ collected: sql<number>`coalesce(sum(${contributionsTable.amount}),0)` })
        .from(contributionsTable).where(and(eq(contributionsTable.cycleId, c.id), eq(contributionsTable.status, "paid")));
      const target = parseFloat(c.targetAmount);
      const collected = parseFloat(String(stats.collected)) || 0;
      return { cycleNumber: c.cycleNumber, collected, target, completionRate: target > 0 ? collected / target : 0, disbursedTo: c.disbursedTo ?? null };
    }));

    const totalCollected = parseFloat(String(totals.totalCollected)) || 0;
    const totalTarget = cycleBreakdown.reduce((s, c) => s + c.target, 0);

    res.json({
      chamaId, totalCollected, totalDisbursed: parseFloat(String(disbTotals.totalDisbursed)) || 0,
      completedCycles: Number(cycleCount.count), totalMembers: Number(memberCount.count),
      collectionRate: totalTarget > 0 ? totalCollected / totalTarget : 0, cycleBreakdown,
    });
  } catch (err) { logger.error({ err }, "getChamaReport"); res.status(500).json({ error: "Internal server error" }); }
});

router.get("/contributions-trend", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const cycles = await db.query.cyclesTable.findMany({ where: eq(cyclesTable.chamaId, chamaId) });
    const trend = await Promise.all(cycles.map(async c => {
      const [stats] = await db.select({
        amount: sql<number>`coalesce(sum(${contributionsTable.amount}),0)`,
        count: sql<number>`count(*)`,
      }).from(contributionsTable).where(and(eq(contributionsTable.cycleId, c.id), eq(contributionsTable.status, "paid")));
      return { label: `Cycle ${c.cycleNumber}`, amount: parseFloat(String(stats.amount)) || 0, count: Number(stats.count) };
    }));
    res.json(trend);
  } catch (err) { logger.error({ err }, "getContributionsTrend"); res.status(500).json({ error: "Internal server error" }); }
});

router.get("/member-standings", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const members = await db.query.membersTable.findMany({ where: and(eq(membersTable.chamaId, chamaId), eq(membersTable.status, "active")) });
    const standings = await Promise.all(members.map(async m => {
      const user = await db.query.usersTable.findFirst({ where: eq(usersTable.id, m.userId) });
      const [stats] = await db.select({
        total: sql<number>`coalesce(sum(${contributionsTable.amount}),0)`,
        missed: sql<number>`count(*) filter (where ${contributionsTable.status} = 'pending')`,
        paid: sql<number>`count(*) filter (where ${contributionsTable.status} = 'paid')`,
        total_c: sql<number>`count(*)`,
      }).from(contributionsTable).where(eq(contributionsTable.memberId, m.id));
      const totalC = Number(stats.total_c);
      const paid = Number(stats.paid);
      return {
        memberId: m.id, userId: m.userId, firstName: user?.firstName ?? "", lastName: user?.lastName ?? "",
        totalContributed: parseFloat(String(stats.total)) || 0, missedCount: Number(stats.missed),
        onTimeRate: totalC > 0 ? paid / totalC : 1, hasReceivedPayout: false,
      };
    }));
    res.json(standings);
  } catch (err) { logger.error({ err }, "getMemberStandings"); res.status(500).json({ error: "Internal server error" }); }
});

export default router;
