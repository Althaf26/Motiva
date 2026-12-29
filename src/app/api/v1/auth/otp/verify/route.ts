import { route } from "@/lib/api";
import { assertAuthOrigin } from "@/lib/auth-credentials";
import { verifyOtpInput } from "@/lib/auth-input";
import { verifyOtp } from "@/lib/auth-login";

export const POST = route({ public: true, body: verifyOtpInput }, async ({ req, body }) => {
  assertAuthOrigin(req);
  return verifyOtp(req, body);
});
