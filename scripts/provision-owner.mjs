import "dotenv/config";

import { randomUUID } from "node:crypto";
import { stdin, stderr } from "node:process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { PrismaNeon } from "@prisma/adapter-neon";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import {
  internalAccountEmail,
  loginIdentifierSchema,
} from "../src/lib/identity.ts";

const [command, ...args] = process.argv.slice(2);
const slotSchema = z.enum(["FIRST", "SECOND"]);
const input = (
  command === "recover"
    ? z.tuple([slotSchema])
    : z.tuple([
        slotSchema,
        loginIdentifierSchema,
        z.string().trim().min(1).max(100),
      ])
).safeParse(args);

if (
  !input.success ||
  !stdin.isTTY ||
  (command !== "provision" && command !== "recover")
) {
  stderr.write(
    'Usage in a local terminal:\n  npm run auth:provision -- FIRST username "Name"\n  npm run auth:recover -- FIRST\n',
  );
  process.exit(1);
}

const connectionString = process.env.DIRECT_URL;
if (!connectionString) {
  stderr.write(
    "Set DIRECT_URL for the database where the owner account will be provisioned.\n",
  );
  process.exit(1);
}

const prompt = createInterface({
  input: stdin,
  output: new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  }),
  terminal: true,
});
let passwordHash;
try {
  stderr.write("Temporary password (hidden): ");
  const password = await prompt.question("");
  stderr.write("\nConfirm temporary password (hidden): ");
  const confirmation = await prompt.question("");
  stderr.write("\n");
  if (
    password !== confirmation ||
    password.length < 12 ||
    password.length > 128
  ) {
    throw new Error("Invalid password");
  }
  passwordHash = await hashPassword(password);
} catch {
  stderr.write("The passwords must match and contain 12 to 128 characters.\n");
  process.exitCode = 1;
} finally {
  prompt.close();
}

if (passwordHash) {
  const [ownerSlot, username, name] = input.data;
  const prisma = new PrismaClient({
    adapter: new PrismaNeon({
      connectionString,
      connectionTimeoutMillis: 12_000,
    }),
    transactionOptions: { maxWait: 12_000, timeout: 12_000 },
  });
  try {
    if (command === "recover") {
      const recovered = await prisma.$transaction(async (transaction) => {
        const owner = await transaction.user.findUnique({
          where: { ownerSlot },
          select: { id: true },
        });
        if (!owner) return false;

        const updated = await transaction.user.updateMany({
          where: {
            id: owner.id,
            loginIdentifiers: { none: { isGoogleEmail: true } },
          },
          data: { mustChangePassword: true },
        });
        if (!updated.count) return false;

        await transaction.account.update({
          where: {
            userId_providerId: { userId: owner.id, providerId: "credential" },
          },
          data: { password: passwordHash },
        });
        await transaction.session.deleteMany({ where: { userId: owner.id } });
        await transaction.authAudit.create({
          data: { actorUserId: owner.id, action: "PASSWORD_RESET" },
        });
        return true;
      });
      if (recovered)
        console.log(`Reset the temporary password for ${ownerSlot}.`);
      else {
        stderr.write(
          "The owner slot is unavailable or already has a Gmail recovery address.\n",
        );
        process.exitCode = 1;
      }
    } else {
      await prisma.$transaction(async (transaction) => {
        const id = randomUUID();
        await transaction.user.create({
          data: { id, ownerSlot, email: internalAccountEmail(id), name },
        });
        await transaction.loginIdentifier.create({
          data: { value: username, userId: id, isUsername: true },
        });
        await transaction.account.create({
          data: {
            id: randomUUID(),
            userId: id,
            accountId: id,
            providerId: "credential",
            password: passwordHash,
          },
        });
        await transaction.authAudit.create({
          data: { actorUserId: id, action: "ACCOUNT_PROVISIONED" },
        });
      });
      console.log(`Provisioned owner slot ${ownerSlot}.`);
    }
  } catch (error) {
    stderr.write(
      error?.code === "P2002"
        ? "That owner slot or sign-in identifier is already in use.\n"
        : "Could not update the account. Check the database connection and migration status.\n",
    );
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
