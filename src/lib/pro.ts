import { z } from "zod";

const riderId = z.string().uuid().transform(id => id.toLowerCase());
const expires = z.string().datetime({ offset: true }).transform(value => new Date(value));
const action = z.union([
  z.tuple([z.literal("activate"), riderId, z.literal("--expires"), expires]),
  z.tuple([z.literal("revoke"), riderId]),
]);

export function parseProArgs(args: string[], now = new Date()) {
  const confirm = args.at(-1) === "--confirm";
  const command = action.parse(confirm ? args.slice(0, -1) : args);
  const id = command[1];
  if (command[0] === "activate") {
    const until = command[3];
    if (!Number.isFinite(+until) || until <= now) {
      throw new Error("Tanggal kedaluwarsa harus setelah waktu sekarang.");
    }
    return { id, confirm, data: { subscriptionTier: "pro" as const, subscriptionExpiresAt: until } };
  }
  return { id, confirm, data: { subscriptionTier: "free" as const, subscriptionExpiresAt: null } };
}

type Rider = {
  id: string;
  role: string;
  subscriptionTier: "free" | "pro";
  subscriptionExpiresAt: Date | null;
};

export function planProChange(command: ReturnType<typeof parseProArgs>, rider: Rider | null) {
  if (!rider || rider.role !== "rider" || rider.id !== command.id) {
    throw new Error("Akun pengendara tidak ditemukan.");
  }
  const { subscriptionTier, subscriptionExpiresAt } = rider;
  const before = { subscriptionTier, subscriptionExpiresAt };
  const after = command.data;
  const changed = subscriptionTier !== after.subscriptionTier ||
    subscriptionExpiresAt?.getTime() !== after.subscriptionExpiresAt?.getTime();
  return {
    before, after, changed,
    write: changed && command.confirm
      ? { where: { id: rider.id, role: "rider" as const, ...before }, data: after }
      : null,
  };
}
