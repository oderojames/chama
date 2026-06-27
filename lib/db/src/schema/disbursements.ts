import { pgTable, text, serial, timestamp, pgEnum, integer, numeric } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { chamasTable } from "./chamas";
import { cyclesTable } from "./cycles";
import { membersTable } from "./members";

export const disbursementStatusEnum = pgEnum("disbursement_status", ["pending", "completed", "failed"]);

export const disbursementsTable = pgTable("disbursements", {
  id: serial("id").primaryKey(),
  chamaId: integer("chama_id").notNull().references(() => chamasTable.id, { onDelete: "cascade" }),
  cycleId: integer("cycle_id").notNull().references(() => cyclesTable.id, { onDelete: "cascade" }),
  memberId: integer("member_id").notNull().references(() => membersTable.id),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  currency: text("currency").notNull().default("KES"),
  status: disbursementStatusEnum("status").notNull().default("pending"),
  notes: text("notes"),
  disbursedAt: timestamp("disbursed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertDisbursementSchema = createInsertSchema(disbursementsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDisbursement = z.infer<typeof insertDisbursementSchema>;
export type Disbursement = typeof disbursementsTable.$inferSelect;
