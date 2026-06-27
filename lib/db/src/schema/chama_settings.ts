import { pgTable, serial, integer, boolean, numeric, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { chamasTable } from "./chamas";

export const chamaSettingsTable = pgTable("chama_settings", {
  id: serial("id").primaryKey(),
  chamaId: integer("chama_id").notNull().unique().references(() => chamasTable.id, { onDelete: "cascade" }),
  allowLatePayments: boolean("allow_late_payments").notNull().default(true),
  latePenaltyAmount: numeric("late_penalty_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  autoReminders: boolean("auto_reminders").notNull().default(true),
  reminderDaysBefore: integer("reminder_days_before").notNull().default(3),
  allowEarlyPayment: boolean("allow_early_payment").notNull().default(true),
  paystackPublicKey: text("paystack_public_key"),
});

export const insertChamaSettingsSchema = createInsertSchema(chamaSettingsTable).omit({ id: true });
export type InsertChamaSettings = z.infer<typeof insertChamaSettingsSchema>;
export type ChamaSettings = typeof chamaSettingsTable.$inferSelect;
