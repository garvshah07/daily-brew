import { askBrewBuddy } from "../services/brewBuddy.service.js";

const MAX_MESSAGE_LENGTH = 2000;

/**
 * POST /api/chat
 * Validates incoming customer message and returns Brew Buddy AI response + sources.
 */
export async function postChat(req, res, next) {
  try {
    const rawMessage = req.body?.message;

    if (typeof rawMessage !== "string" || rawMessage.trim().length === 0) {
      return res.status(400).json({
        error: "Field 'message' is required and must be a non-empty string.",
      });
    }

    const message = rawMessage.trim();
    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        error: `Message exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters.`,
      });
    }

    const result = await askBrewBuddy(message);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}
