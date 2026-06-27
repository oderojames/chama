import { Router } from "express";
import { db } from "@workspace/db";
import { invitationsTable, membersTable, usersTable, chamasTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";
import crypto from "node:crypto";

const router = Router({ mergeParams: true });

function invRow(i: typeof invitationsTable.$inferSelect) {
  return {
    id: i.id, chamaId: i.chamaId, email: i.email, token: i.token,
    status: i.status, createdAt: i.createdAt.toISOString(), expiresAt: i.expiresAt.toISOString(),
  };
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const rows = await db.query.invitationsTable.findMany({ where: eq(invitationsTable.chamaId, chamaId) });
    res.json(rows.map(invRow));
  } catch (err) { logger.error({ err }, "listInvitations"); res.status(500).json({ error: "Internal server error" }); }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const { email } = req.body;
    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const [inv] = await db.insert(invitationsTable).values({ chamaId, email, token, expiresAt }).returning();
    res.status(201).json(invRow(inv));
  } catch (err) { logger.error({ err }, "createInvitation"); res.status(500).json({ error: "Internal server error" }); }
});

export const invitationActionsRouter = Router();

invitationActionsRouter.post("/:token/accept", requireAuth, async (req, res) => {
  try {
    const inv = await db.query.invitationsTable.findFirst({ where: eq(invitationsTable.token, String(req.params.token)) });
    if (!inv || inv.status !== "pending" || inv.expiresAt < new Date()) {
      res.status(400).json({ error: "Invalid or expired invitation" }); return;
    }
    await db.update(invitationsTable).set({ status: "accepted" }).where(eq(invitationsTable.id, inv.id));
    const user = await db.query.usersTable.findFirst({ where: eq(usersTable.id, req.user!.userId) });
    const chama = await db.query.chamasTable.findFirst({ where: eq(chamasTable.id, inv.chamaId) });
    const existing = await db.query.membersTable.findFirst({
      where: and(eq(membersTable.chamaId, inv.chamaId), eq(membersTable.userId, req.user!.userId))
    });
    if (existing) { res.status(400).json({ error: "Already a member" }); return; }
    const members = await db.query.membersTable.findMany({ where: eq(membersTable.chamaId, inv.chamaId) });
    const [member] = await db.insert(membersTable).values({
      chamaId: inv.chamaId, userId: req.user!.userId, role: "member", position: members.length + 1,
    }).returning();
    const { passwordHash: _, ...safeUser } = user!;
    res.json({ id: member.id, chamaId: member.chamaId, userId: member.userId, role: member.role, status: member.status, position: member.position, joinedAt: member.joinedAt.toISOString(), user: { ...safeUser, avatarUrl: safeUser.avatarUrl ?? null }, totalContributed: 0, hasReceivedPayout: false });
  } catch (err) { logger.error({ err }, "acceptInvitation"); res.status(500).json({ error: "Internal server error" }); }
});

invitationActionsRouter.delete("/:token", requireAuth, async (req, res) => {
  try {
    await db.update(invitationsTable).set({ status: "revoked" }).where(eq(invitationsTable.token, String(req.params.token)));
    res.status(204).send();
  } catch (err) { logger.error({ err }, "revokeInvitation"); res.status(500).json({ error: "Internal server error" }); }
});

export default router;
