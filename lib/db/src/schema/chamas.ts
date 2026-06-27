import { pgTable, text, serial, timestamp, pgEnum, integer, numeric } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const chamaFrequencyEnum = pgEnum("chama_frequency", ["daily", "weekly", "biweekly", "monthly"]);
export const chamaStatusEnum = pgEnum("chama_status", ["active", "paused", "completed", "draft"]);

export const chamasTable = pgTable("chamas", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  contributionAmount: numeric("contribution_amount", { precision: 12, scale: 2 }).notNull(),
  frequency: chamaFrequencyEnum("frequency").notNull(),
  currency: text("currency").notNull().default("KES"),
  status: chamaStatusEnum("status").notNull().default("draft"),
  maxMembers: integer("max_members").notNull(),
  currentCycle: integer("current_cycle").notNull().default(0),
  startDate: text("start_date"),
  country: text("country").notNull().default("Kenya"),
  meetingDay: text("meeting_day"),
  paymentDeadline: text("payment_deadline"),
  penaltyAmount: numeric("penalty_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  penaltyRules: text("penalty_rules").notNull().default(""),
  bankAccountNumber: text("bank_account_number"),
  bankName: text("bank_name"),
  paystackSubaccountCode: text("paystack_subaccount_code"),
  mpesaNumber: text("mpesa_number"),
  inviteCode: text("invite_code").notNull().unique(),
  creatorId: integer("creator_id").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertChamaSchema = createInsertSchema(chamasTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertChama = z.infer<typeof insertChamaSchema>;
export type Chama = typeof chamasTable.$inferSelect;
