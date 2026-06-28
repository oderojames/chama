import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import usersRouter from "./users";
import chamasRouter from "./chamas";
import membersRouter from "./members";
import invitationsRouter, { invitationActionsRouter } from "./invitations";
import contributionsRouter, { contributionVerifyRouter } from "./contributions";
import notificationsRouter from "./notifications";
import reportsRouter from "./reports";
import settingsRouter from "./settings";
import adminRouter from "./admin";
import banksRouter from "./banks";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/users", usersRouter);
router.use("/banks", banksRouter);
router.use("/chamas", chamasRouter);
router.use("/chamas/:chamaId/members", membersRouter);
router.use("/chamas/:chamaId/invitations", invitationsRouter);
router.use("/chamas/:chamaId", contributionsRouter);
router.use("/contributions", contributionVerifyRouter);
router.use("/invitations", invitationActionsRouter);
router.use("/notifications", notificationsRouter);
router.use("/chamas/:chamaId/reports", reportsRouter);
router.use("/chamas/:chamaId/settings", settingsRouter);
router.use("/admin", adminRouter);

export default router;
