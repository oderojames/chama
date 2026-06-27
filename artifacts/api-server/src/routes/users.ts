import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router();

router.get("/profile", requireAuth, async (req, res) => {
  try {
    const user = await db.query.usersTable.findFirst({ where: eq(usersTable.id, req.user!.userId) });
    if (!user) { res.status(404).json({ error: "Not found" }); return; }
    const { passwordHash: _, ...safeUser } = user;
    res.json({ ...safeUser, avatarUrl: safeUser.avatarUrl ?? null });
  } catch (err) {
    logger.error({ err }, "getProfile error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/profile", requireAuth, async (req, res) => {
  try {
    const { firstName, lastName, phone, avatarUrl } = req.body;
    const updates: Partial<typeof usersTable.$inferInsert> = {};
    if (firstName) updates.firstName = firstName;
    if (lastName) updates.lastName = lastName;
    if (phone) updates.phone = phone;
    if (avatarUrl !== undefined) updates.avatarUrl = avatarUrl;
    const [updated] = await db.update(usersTable).set(updates).where(eq(usersTable.id, req.user!.userId)).returning();
    const { passwordHash: _, ...safeUser } = updated;
    res.json({ ...safeUser, avatarUrl: safeUser.avatarUrl ?? null });
  } catch (err) {
    logger.error({ err }, "updateProfile error");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
