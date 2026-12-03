/**
 * Gives an existing user the owner role.
 *
 * Usage (from backend/): npm run set-owner -- person@example.com
 *
 * Owners can manage users and account requests, and nobody can change their own role in the
 * app, so the first owner has to be set here. After that, owners can promote others from the
 * Manage > Users tab.
 */
import fs from "node:fs";
import path from "node:path";

import { PrismaPg } from "@prisma/adapter-pg";
import dotenv from "dotenv";

import { PrismaClient } from "../src/generated/prisma/client.js";

const cwd = process.cwd();
const envPath = path.join(cwd, ".env");
const envBackendPath = path.join(cwd, ".env.backend");
const loadPath = fs.existsSync(envPath)
  ? envPath
  : fs.existsSync(envBackendPath)
    ? envBackendPath
    : envPath;
dotenv.config({ path: loadPath });

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    throw new Error("Usage: npm run set-owner -- person@example.com");
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { supabase_user_id: true, email: true, role: true },
  });
  if (!user) {
    throw new Error(`No user with email ${email}. Add them in the app first.`);
  }
  if (user.role === "owner") {
    console.info(`${user.email} is already an owner.`);
    return;
  }

  await prisma.user.update({
    where: { supabase_user_id: user.supabase_user_id },
    data: { role: "owner" },
  });
  console.info(`${user.email} is now an owner (was ${user.role}).`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
