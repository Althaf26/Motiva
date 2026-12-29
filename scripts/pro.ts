import { prisma } from "@/lib/prisma";
import { parseProArgs, planProChange } from "@/lib/pro";

async function main() {
  const command = parseProArgs(process.argv.slice(2));
  const rider = await prisma.user.findFirst({
    where: { id: command.id, role: "rider" },
    select: { id: true, role: true, subscriptionTier: true, subscriptionExpiresAt: true },
  });
  const plan = planProChange(command, rider);
  console.log(JSON.stringify({ riderId: command.id, before: plan.before, after: plan.after }, null, 2));
  if (!plan.changed) return console.log("Paket sudah sesuai. Tidak ada perubahan.");
  if (!plan.write) return console.log("Pratinjau. Tambahkan --confirm di akhir untuk menyimpan.");
  // A concurrent tier change or role reassignment must invalidate this write.
  if (plan.after.subscriptionExpiresAt && plan.after.subscriptionExpiresAt <= new Date()) {
    throw new Error("Masa berlaku sudah berakhir.");
  }
  const { count } = await prisma.user.updateMany(plan.write);
  if (count !== 1) throw new Error("Data telah berubah. Ulangi pratinjau.");
  console.log("Paket pengendara berhasil diperbarui.");
}

main().catch(error => {
  const message = error?.constructor === Error ? error.message : "Periksa argumen, UUID pengendara, dan koneksi database.";
  console.error(message);
  console.error("npm run db:pro -- activate <UUID> --expires <ISO-8601> [--confirm]");
  console.error("npm run db:pro -- revoke <UUID> [--confirm]");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
