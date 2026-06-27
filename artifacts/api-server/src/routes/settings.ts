import { Router } from "express";
import { db } from "@workspace/db";
import { chamaSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router({ mergeParams: true });

function settRow(s: typeof chamaSettingsTable.$inferSelect) {
  return {
    chamaId: s.chamaId, allowLatePayments: s.allowLatePayments,
    latePenaltyAmount: parseFloat(s.latePenaltyAmount),
    autoReminders: s.autoReminders, reminderDaysBefore: s.reminderDaysBefore,
    allowEarlyPayment: s.allowEarlyPayment, paystackPublicKey: s.paystackPublicKey ?? null,
  };
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    let settings = await db.query.chamaSettingsTable.findFirst({ where: eq(chamaSettingsTable.chamaId, chamaId) });
    if (!settings) {
      const [created] = await db.insert(chamaSettingsTable).values({ chamaId }).returning();
      settings = created;
    }
    res.json(settRow(settings));
  } catch (err) { logger.error({ err }, "getChamaSettings"); res.status(500).json({ error: "Internal server error" }); }
});

router.patch("/", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));
    const { allowLatePayments, latePenaltyAmount, autoReminders, reminderDaysBefore, allowEarlyPayment, paystackPublicKey } = req.body;
    const updates: Partial<typeof chamaSettingsTable.$inferInsert> = {};
    if (allowLatePayments !== undefined) updates.allowLatePayments = allowLatePayments;
    if (latePenaltyAmount !== undefined) updates.latePenaltyAmount = String(latePenaltyAmount);
    if (autoReminders !== undefined) updates.autoReminders = autoReminders;
    if (reminderDaysBefore !== undefined) updates.reminderDaysBefore = reminderDaysBefore;
    if (allowEarlyPayment !== undefined) updates.allowEarlyPayment = allowEarlyPayment;
    if (paystackPublicKey !== undefined) updates.paystackPublicKey = paystackPublicKey;
    const [updated] = await db.update(chamaSettingsTable).set(updates).where(eq(chamaSettingsTable.chamaId, chamaId)).returning();
    res.json(settRow(updated));
  } catch (err) { logger.error({ err }, "updateChamaSettings"); res.status(500).json({ error: "Internal server error" }); }
});

export default router;
