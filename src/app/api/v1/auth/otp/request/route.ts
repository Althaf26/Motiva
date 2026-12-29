import { route } from "@/lib/api";
import { assertAuthOrigin } from "@/lib/auth-credentials";
import { requestOtpInput } from "@/lib/auth-input";
import { requestOtp } from "@/lib/auth-login";

export const POST = route({ public: true, body: requestOtpInput }, async ({ req, body }) => {
  assertAuthOrigin(req);
  return requestOtp(req, body);
});
