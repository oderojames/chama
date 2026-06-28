import { pgTable, serial, timestamp, pgEnum, integer, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { chamasTable } from "./chamas";

export const memberRoleEnum = pgEnum("member_role", ["creator", "admin", "treasurer", "member"]);
export const memberStatusEnum = pgEnum("member_status", ["active", "suspended", "left"]);

export const membersTable = pgTable("members", {
  id: serial("id").primaryKey(),
  chamaId: integer("chama_id").notNull().references(() => chamasTable.id, { onDelete: "cascade" }),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  role: memberRoleEnum("role").notNull().default("member"),
  status: memberStatusEnum("status").notNull().default("active"),
  position: integer("position").notNull().default(0),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),

  /** Paystack authorization_code from a successful card payment — used for recurring charges */
  paystackAuthCode: text("paystack_auth_code"),
  /** Preferred payment channel: "mobile_money" | "card" */
  paymentChannel: text("payment_channel"),
  /** Phone number for mobile money recurring charges (e.g. M-Pesa) */
  paymentPhone: text("payment_phone"),
});

export const insertMemberSchema = createInsertSchema(membersTable).omit({ id: true, joinedAt: true, updatedAt: true });
export type InsertMember = z.infer<typeof insertMemberSchema>;
export type Member = typeof membersTable.$inferSelect;
