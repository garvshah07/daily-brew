import { Router } from "express";
import {
  getOrderSearch,
  getTickets,
  patchTicketReply,
} from "../controllers/support.controller.js";

const router = Router();

router.get("/orders/search", getOrderSearch);
router.get("/tickets", getTickets);
router.patch("/tickets/:ticketId/reply", patchTicketReply);

export default router;
