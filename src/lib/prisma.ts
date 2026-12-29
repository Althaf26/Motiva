import { PrismaClient, type Prisma } from '@prisma/client'

export type Tx = Prisma.TransactionClient
const db = globalThis as unknown as { motiva?: PrismaClient }
export const prisma = db.motiva ?? new PrismaClient({
  log: [], errorFormat: 'minimal',
  transactionOptions: { maxWait: 8000, timeout: 15000 },
})
if (process.env.NODE_ENV !== 'production') db.motiva = prisma

