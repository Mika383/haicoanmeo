import "server-only";

import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/generated/prisma/client";

const globalDatabase: typeof globalThis & {
  haicoanmeoPrisma?: PrismaClient;
  haicoanmeoPrismaConstructor?: typeof PrismaClient;
} = globalThis;

export function getPrisma() {
  if (
    globalDatabase.haicoanmeoPrisma &&
    (process.env.NODE_ENV === "production" ||
      globalDatabase.haicoanmeoPrismaConstructor === PrismaClient)
  ) {
    return globalDatabase.haicoanmeoPrisma;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is missing");

  const adapter = new PrismaNeon({
    connectionString,
    connectionTimeoutMillis: 12_000,
  });
  const prisma = new PrismaClient({
    adapter,
    transactionOptions: { maxWait: 12_000, timeout: 12_000 },
  });
  globalDatabase.haicoanmeoPrisma = prisma;
  globalDatabase.haicoanmeoPrismaConstructor = PrismaClient;
  return prisma;
}
