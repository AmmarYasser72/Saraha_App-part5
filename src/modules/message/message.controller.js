import { Router } from "express";
import * as messageService from "./message.service.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";

const router = Router();

router.post("/", async (req, res, next) => {
  try {
    const message = await messageService.createMessage(req.body);
    res.status(201).json({
      message: "Message sent successfully",
      result: message,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/", authMiddleware, async (req, res, next) => {
  try {
    const messages = await messageService.getInbox(req.user._id);
    res.json({
      message: "Inbox loaded successfully",
      result: messages,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", authMiddleware, async (req, res, next) => {
  try {
    const message = await messageService.getMessageById({
      userId: req.user._id,
      messageId: req.params.id,
    });

    res.json({
      message: "Message loaded successfully",
      result: message,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
