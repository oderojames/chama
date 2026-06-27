import { Router } from "express";
import { db } from "@workspace/db";
import { chamasTable, usersTable, membersTable, contributionsTable, disbursementsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router();

router.use(requireAuth, requireAdmin);

router.get("/stats", async (_req, res) => {
  try {
    const [chamaStats] = await db.select({
      total: sql<number>`count(*)`,
      active: sql<number>`count(*) filter (where ${chamasTable.status} = 'active')`,
    }).from(chamasTable);
    const [userStats] = await db.select({ total: sql<number>`count(*)` }).from(usersTable);
    const [memberStats] = await db.select({ active: sql<number>`count(*) filter (where ${membersTable.status} = 'active')` }).from(membersTable);
    const [contribStats] = await db.select({ total: sql<number>`coalesce(sum(${contributionsTable.amount}) filter (where ${contributionsTable.status} = 'paid'), 0)` }).from(contributionsTable);
    const [disbStats] = await db.select({ total: sql<number>`coalesce(sum(${disbursementsTable.amount}), 0)` }).from(disbursementsTable);
    res.json({
      totalChamas: Number(chamaStats.total), totalUsers: Number(userStats.total),
      totalContributions: parseFloat(String(contribStats.total)) || 0,
      totalDisbursed: parseFloat(String(disbStats.total)) || 0,
      activeChamas: Number(chamaStats.active), activeMemberships: Number(memberStats.active),
    });
  } catch (err) { logger.error({ err }, "adminStats"); res.status(500).json({ error: "Internal server error" }); }
});

router.get("/chamas", async (_req, res) => {
  try {
    const rows = await db.query.chamasTable.findMany();
    res.json(rows.map(c => ({
      id: c.id, name: c.name, description: c.description, contributionAmount: parseFloat(c.contributionAmount),
      frequency: c.frequency, currency: c.currency, status: c.status, maxMembers: c.maxMembers,
      currentCycle: c.currentCycle, startDate: c.startDate ?? null, creatorId: c.creatorId, memberCount: 0,
      createdAt: c.createdAt.toISOString(),
    })));
  } catch (err) { logger.error({ err }, "adminListChamas"); res.status(500).json({ error: "Internal server error" }); }
});

router.get("/users", async (_req, res) => {
  try {
    const rows = await db.query.usersTable.findMany();
    res.json(rows.map(u => { const { passwordHash: _, ...safe } = u; return { ...safe, avatarUrl: safe.avatarUrl ?? null, createdAt: u.createdAt.toISOString() }; }));
  } catch (err) { logger.error({ err }, "adminListUsers"); res.status(500).json({ error: "Internal server error" }); }
});

export default router;
