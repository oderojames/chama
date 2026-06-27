import { Router } from "express";
import { db } from "@workspace/db";
import { notificationsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router();

function notifRow(n: typeof notificationsTable.$inferSelect) {
  return { id: n.id, userId: n.userId, type: n.type, title: n.title, message: n.message, read: n.read, chamaId: n.chamaId ?? null, createdAt: n.createdAt.toISOString() };
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const rows = await db.query.notificationsTable.findMany({ where: eq(notificationsTable.userId, req.user!.userId) });
    res.json(rows.map(notifRow));
  } catch (err) { logger.error({ err }, "listNotifications"); res.status(500).json({ error: "Internal server error" }); }
});

router.patch("/:notificationId/read", requireAuth, async (req, res) => {
  try {
    const [updated] = await db.update(notificationsTable)
      .set({ read: true })
      .where(and(eq(notificationsTable.id, parseInt(String(req.params.notificationId))), eq(notificationsTable.userId, req.user!.userId)))
      .returning();
    res.json(notifRow(updated));
  } catch (err) { logger.error({ err }, "markNotificationRead"); res.status(500).json({ error: "Internal server error" }); }
});

router.patch("/read-all", requireAuth, async (req, res) => {
  try {
    await db.update(notificationsTable).set({ read: true }).where(eq(notificationsTable.userId, req.user!.userId));
    res.json({ message: "All marked as read" });
  } catch (err) { logger.error({ err }, "markAllRead"); res.status(500).json({ error: "Internal server error" }); }
});

export default router;
