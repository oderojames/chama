import { Router } from "express";
import { db } from "@workspace/db";
import {
  chamasTable, membersTable, activityLogsTable, cyclesTable,
  contributionsTable, chamaSettingsTable
} from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router();

function chamaRow(c: typeof chamasTable.$inferSelect, memberCount = 0) {
  return {
    id: c.id, name: c.name, description: c.description,
    contributionAmount: parseFloat(c.contributionAmount),
    frequency: c.frequency, currency: c.currency, status: c.status,
    maxMembers: c.maxMembers, currentCycle: c.currentCycle,
    startDate: c.startDate ?? null, creatorId: c.creatorId,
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
    const { name, description, contributionAmount, frequency, currency, maxMembers, startDate } = req.body;
    const [chama] = await db.insert(chamasTable).values({
      name, description: description ?? "", contributionAmount: String(contributionAmount),
      frequency, currency: currency ?? "KES", maxMembers, startDate: startDate ?? null,
      creatorId: req.user!.userId, status: "active",
    }).returning();
    await db.insert(membersTable).values({ chamaId: chama.id, userId: req.user!.userId, role: "creator", position: 1 });
    await db.insert(chamaSettingsTable).values({ chamaId: chama.id });
    await db.insert(activityLogsTable).values({ chamaId: chama.id, type: "chama_created", description: `${name} chama was created` });
    res.status(201).json(chamaRow(chama, 1));
  } catch (err) { logger.error({ err }, "createChama"); res.status(500).json({ error: "Internal server error" }); }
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
    const { name, description, status, maxMembers } = req.body;
    const updates: Partial<typeof chamasTable.$inferInsert> = {};
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (status !== undefined) updates.status = status;
    if (maxMembers !== undefined) updates.maxMembers = maxMembers;
    const [updated] = await db.update(chamasTable).set(updates).where(eq(chamasTable.id, chamaId)).returning();
    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(membersTable).where(and(eq(membersTable.chamaId, chamaId), eq(membersTable.status, "active")));
    res.json(chamaRow(updated, Number(count)));
  } catch (err) { logger.error({ err }, "updateChama"); res.status(500).json({ error: "Internal server error" }); }
});

router.delete("/:chamaId", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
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
