import { Router } from "express";
import { db } from "@workspace/db";
import { membersTable, usersTable, contributionsTable, activityLogsTable } from "@workspace/db";
import { eq, and, sql, max } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";

const router = Router({ mergeParams: true });

type MemberRole = "creator" | "admin" | "treasurer" | "member";

/** Roles that can manage members and chama settings */
const ADMIN_ROLES: MemberRole[] = ["creator", "admin"];
/** Roles that can edit rotation order */
const ROTATION_ROLES: MemberRole[] = ["creator", "admin", "treasurer"];

/** Get the calling user's role in this chama. Returns null if not a member. */
async function getCallerRole(chamaId: number, userId: number): Promise<MemberRole | null> {
  const member = await db.query.membersTable.findFirst({
    where: and(eq(membersTable.chamaId, chamaId), eq(membersTable.userId, userId)),
  });
  return (member?.role as MemberRole) ?? null;
}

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

router.post("/", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));

    // Only creator/admin can add members
    const callerRole = await getCallerRole(chamaId, req.user!.userId);
    if (!callerRole || !ADMIN_ROLES.includes(callerRole)) {
      res.status(403).json({ error: "Only admins can add members to a chama." });
      return;
    }

    const { firstName, lastName, email, role } = req.body;
    if (!firstName || !lastName || !email) {
      res.status(400).json({ error: "firstName, lastName, and email are required" });
      return;
    }

    let user = await db.query.usersTable.findFirst({ where: eq(usersTable.email, email.toLowerCase()) });
    if (!user) {
      const placeholderPassword = await bcrypt.hash(randomBytes(16).toString("hex"), 10);
      [user] = await db.insert(usersTable).values({
        email: email.toLowerCase(),
        passwordHash: placeholderPassword,
        firstName,
        lastName,
        phone: "",
        role: "user",
      }).returning();
    }

    const existing = await db.query.membersTable.findFirst({
      where: and(eq(membersTable.chamaId, chamaId), eq(membersTable.userId, user.id)),
    });
    if (existing) {
      res.status(409).json({ error: "This person is already a member of the chama" });
      return;
    }

    const [{ maxPos }] = await db.select({ maxPos: max(membersTable.position) })
      .from(membersTable).where(eq(membersTable.chamaId, chamaId));
    const position = (maxPos ?? 0) + 1;

    const [member] = await db.insert(membersTable).values({
      chamaId,
      userId: user.id,
      role: (role as "admin" | "member") ?? "member",
      status: "active",
      position,
    }).returning();

    await db.insert(activityLogsTable).values({
      chamaId,
      type: "member_added",
      description: `${firstName} ${lastName} was added as a member`,
    });

    res.status(201).json(await memberRow(member));
  } catch (err) { logger.error({ err }, "addMember"); res.status(500).json({ error: "Internal server error" }); }
});

router.patch("/reorder", requireAuth, async (req, res) => {
  try {
    const chamaId = parseInt(String(req.params.chamaId));

    // Only creator/admin/treasurer can edit rotation
    const callerRole = await getCallerRole(chamaId, req.user!.userId);
    if (!callerRole || !ROTATION_ROLES.includes(callerRole)) {
      res.status(403).json({ error: "Only the treasurer or an admin can edit the rotation order." });
      return;
    }

    const { positions } = req.body as { positions: { memberId: number; position: number }[] };
    if (!Array.isArray(positions) || positions.length === 0) {
      res.status(400).json({ error: "positions array is required" }); return;
    }
    await Promise.all(
      positions.map(({ memberId, position }) =>
        db.update(membersTable)
          .set({ position })
          .where(and(eq(membersTable.id, memberId), eq(membersTable.chamaId, chamaId)))
      )
    );
    const members = await db.query.membersTable.findMany({ where: eq(membersTable.chamaId, chamaId) });
    res.json(await Promise.all(members.map(memberRow)));
  } catch (err) { logger.error({ err }, "reorderMembers"); res.status(500).json({ error: "Internal server error" }); }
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
    const chamaId = parseInt(String(req.params.chamaId));
    const memberId = parseInt(String(req.params.memberId));

    // Only creator/admin can change roles or suspend/remove
    const callerRole = await getCallerRole(chamaId, req.user!.userId);
    if (!callerRole || !ADMIN_ROLES.includes(callerRole)) {
      res.status(403).json({ error: "Only admins can update member details." });
      return;
    }

    const { role, status, position } = req.body;

    // Prevent demoting the creator
    const target = await db.query.membersTable.findFirst({
      where: and(eq(membersTable.id, memberId), eq(membersTable.chamaId, chamaId)),
    });
    if (target?.role === "creator" && role && role !== "creator") {
      res.status(403).json({ error: "The chama creator's role cannot be changed." });
      return;
    }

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
    const chamaId = parseInt(String(req.params.chamaId));
    const memberId = parseInt(String(req.params.memberId));

    // Only creator/admin can remove members
    const callerRole = await getCallerRole(chamaId, req.user!.userId);
    if (!callerRole || !ADMIN_ROLES.includes(callerRole)) {
      res.status(403).json({ error: "Only admins can remove members." });
      return;
    }

    // Prevent removing the creator
    const target = await db.query.membersTable.findFirst({
      where: and(eq(membersTable.id, memberId), eq(membersTable.chamaId, chamaId)),
    });
    if (target?.role === "creator") {
      res.status(403).json({ error: "The chama creator cannot be removed." });
      return;
    }

    await db.delete(membersTable).where(eq(membersTable.id, memberId));
    res.status(204).send();
  } catch (err) { logger.error({ err }, "removeMember"); res.status(500).json({ error: "Internal server error" }); }
});

export default router;
