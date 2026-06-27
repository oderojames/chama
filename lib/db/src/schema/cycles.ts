import { pgTable, text, serial, timestamp, pgEnum, integer, numeric } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { chamasTable } from "./chamas";
import { membersTable } from "./members";

export const cycleStatusEnum = pgEnum("cycle_status", ["upcoming", "active", "completed"]);

export const cyclesTable = pgTable("cycles", {
  id: serial("id").primaryKey(),
  chamaId: integer("chama_id").notNull().references(() => chamasTable.id, { onDelete: "cascade" }),
  cycleNumber: integer("cycle_number").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  status: cycleStatusEnum("status").notNull().default("upcoming"),
  targetAmount: numeric("target_amount", { precision: 12, scale: 2 }).notNull(),
  collectedAmount: numeric("collected_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  paymentDay: integer("payment_day"),
  disbursedTo: integer("disbursed_to").references(() => membersTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertCycleSchema = createInsertSchema(cyclesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertCycle = z.infer<typeof insertCycleSchema>;
export type Cycle = typeof cyclesTable.$inferSelect;
