import { route } from "@/lib/api";
import { assertAuthOrigin } from "@/lib/auth-credentials";
import { googleInput } from "@/lib/auth-input";
import { googleLogin } from "@/lib/auth-login";

export const POST = route({ public: true, body: googleInput }, async ({ req, body }) => {
  assertAuthOrigin(req);
  return googleLogin(req, body.idToken);
});
