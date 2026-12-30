import "server-only";

import { PrismaClient } from "@/generated/prisma/client";
import { ResilientPrismaNeon, runPrismaOperation } from "./prisma-connection";

const globalDatabase: typeof globalThis & {
  haicoanmeoPrisma?: ReturnType<typeof createPrisma>;
  haicoanmeoPrismaConstructor?: typeof PrismaClient;
} = globalThis;

function createPrisma(connectionString: string) {
  const prisma = new PrismaClient({
    adapter: new ResilientPrismaNeon(connectionString),
    transactionOptions: { maxWait: 12_000, timeout: 12_000 },
  });
  const withConnectionPolicy = prisma.$extends({
    query: {
      $allOperations(context) {
        return runPrismaOperation(context, () => context.query(context.args));
      },
    },
  });
  // This query-only extension preserves the model and transaction contracts.
  // Prisma's extension types use different delegate signatures even without model extensions.
  return withConnectionPolicy as unknown as typeof prisma;
}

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

  const prisma = createPrisma(connectionString);
  globalDatabase.haicoanmeoPrisma = prisma;
  globalDatabase.haicoanmeoPrismaConstructor = PrismaClient;
  return prisma;
}
