import express from "express";
import * as authController from "./auth.controller.js";
import passport, { isGoogleAuthConfigured } from "../../config/passport.js";



const router = express.Router();

router.post("/signup", authController.signup);
router.post("/verify", authController.verifyOtp);
router.post("/login", authController.login);
router.post("/forgot-password", authController.forgotPassword);
router.get("/reset-password/access", authController.consumeResetLink);
router.post("/reset-password", authController.resetPassword);

if (isGoogleAuthConfigured) {
  router.get(
    "/google",
    passport.authenticate("google", {
      scope: ["profile", "email"],
    })
  );

  router.get(
    "/google/callback",
    passport.authenticate("google", { session: false }),
    (req, res) => {
      res.json({ user: req.user });
    }
  );
} else {
  router.get("/google", (req, res) => {
    res.status(503).json({
      message: "Google auth is not configured",
      requiredEnv: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    });
  });

  router.get("/google/callback", (req, res) => {
    res.status(503).json({
      message: "Google auth is not configured",
      requiredEnv: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    });
  });
}
export default router;
