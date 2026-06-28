import { Router } from "express";
import { requireAuth } from "../middlewares/auth";
import { listBanks } from "../lib/paystack";
import { logger } from "../lib/logger";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const country = typeof req.query.country === "string" ? req.query.country : "ghana";
    const banks = await listBanks(country);
    res.json(banks.map(b => ({ code: b.code, name: b.name, currency: b.currency })));
  } catch (err) {
    logger.error({ err }, "listBanks");
    res.status(502).json({ error: "Could not load bank list. Please try again." });
  }
});

export default router;
