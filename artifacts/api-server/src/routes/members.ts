import { Router } from "express";
import { db } from "@workspace/db";
import { membersTable, usersTable, contributionsTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router({ mergeParams: true });

function safeUser(u: typeof usersTable.$inferSelect) {
  const { passwordHash: _, ...rest } = u;
  return { ...rest, avatarUrl: rest.avatarUrl ?? null };
}

async function memberRow(m: typeof membersTable.$inferSelect) {
  const user = await db.query.usersTable.findFirst({ where: eq(usersTable.id, m.userId) });
  const [stats] = await db.select({ total: sql<number>`coalesce(sum(${contributionsTable.amount}),0)` })
    .from(contributionsTable).where(and(eq(contributionsTable.memberId, m.id), eq(contributionsTable.status, "paid")));
  return {
    id: m.id, chamaId: m.chamaId, userId: m.userId, role: m.role, status: m.status,
    position: m.position, joinedAt: m.joinedAt.toISOString(),
    user: user ? safeUser(user) : null,
    totalContributed: parseFloat(String(stats.total)) || 0,
    hasReceivedPayout: false,
  };
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const members = await db.query.membersTable.findMany({ where: eq(membersTable.chamaId, chamaId) });
    res.json(await Promise.all(members.map(memberRow)));
  } catch (err) { logger.error({ err }, "listMembers"); res.status(500).json({ error: "Internal server error" }); }
});

router.get("/:memberId", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const memberId = parseInt(String(req.params.memberId));
    const member = await db.query.membersTable.findFirst({
      where: and(eq(membersTable.id, memberId), eq(membersTable.chamaId, chamaId)),
    });
    if (!member) { res.status(404).json({ error: "Not found" }); return; }
    res.json(await memberRow(member));
  } catch (err) { logger.error({ err }, "getMember"); res.status(500).json({ error: "Internal server error" }); }
});

router.patch("/:memberId", requireAuth, async (req, res) => {
  try {
    const memberId = parseInt(String(req.params.memberId));
    const { role, status, position } = req.body;
    const updates: Partial<typeof membersTable.$inferInsert> = {};
    if (role !== undefined) updates.role = role;
    if (status !== undefined) updates.status = status;
    if (position !== undefined) updates.position = position;
    const [updated] = await db.update(membersTable).set(updates).where(eq(membersTable.id, memberId)).returning();
    res.json(await memberRow(updated));
  } catch (err) { logger.error({ err }, "updateMember"); res.status(500).json({ error: "Internal server error" }); }
});

router.delete("/:memberId", requireAuth, async (req, res) => {
  try {
    const memberId = parseInt(String(req.params.memberId));
    await db.delete(membersTable).where(eq(membersTable.id, memberId));
    res.status(204).send();
  } catch (err) { logger.error({ err }, "removeMember"); res.status(500).json({ error: "Internal server error" }); }
});

export default router;
