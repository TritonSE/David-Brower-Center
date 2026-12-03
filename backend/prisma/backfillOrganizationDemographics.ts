/**
 * Fills in `location` and `budget` on existing organizations from prisma/data/organizations.json,
 * matching on `projectId`. Unlike `prisma db seed`, nothing is deleted and no other field is touched.
 *
 *   npm run backfill-demographics            # dry run: prints what would change
 *   npm run backfill-demographics -- --apply # writes the changes
 *
 * Only empty fields are filled. If an organization already has a different value, it is
 * reported as a conflict and left alone.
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

type OrgData = {
  projectId: string;
  name: string;
  location?: string | null;
  budget?: string | null;
};

const FIELDS = ["location", "budget"] as const;

const apply = process.argv.includes("--apply");
const dataPath = path.join(cwd, "prisma", "data", "organizations.json");
const organizationsData = JSON.parse(fs.readFileSync(dataPath, "utf-8")) as OrgData[];

async function main(): Promise<void> {
  console.info(`${apply ? "APPLYING" : "DRY RUN (pass --apply to write)"} using ${dataPath}`);

  const existing = await prisma.organization.findMany({
    select: { id: true, projectId: true, name: true, location: true, budget: true },
  });
  const byProjectId = new Map(existing.map((org) => [org.projectId, org]));

  let updated = 0;
  let unchanged = 0;
  let conflicts = 0;
  const missing: string[] = [];

  for (const source of organizationsData) {
    const hasValues = FIELDS.some((field) => source[field]);
    if (!hasValues) continue;

    const org = byProjectId.get(source.projectId);
    if (!org) {
      missing.push(`${source.name} (${source.projectId})`);
      continue;
    }

    const data: Partial<Record<(typeof FIELDS)[number], string>> = {};
    for (const field of FIELDS) {
      const wanted = source[field]?.trim();
      if (!wanted) continue;
      const current = org[field]?.trim();
      if (!current) {
        data[field] = wanted;
      } else if (current !== wanted) {
        conflicts += 1;
        console.warn(`  CONFLICT ${org.name}: ${field} is "${current}", data has "${wanted}"`);
      }
    }

    if (Object.keys(data).length === 0) {
      unchanged += 1;
      continue;
    }

    console.info(`  ${org.name}: ${JSON.stringify(data)}`);
    if (apply) {
      // eslint-disable-next-line no-await-in-loop
      await prisma.organization.update({ where: { id: org.id }, data });
    }
    updated += 1;
  }

  if (missing.length > 0) {
    console.warn(`Not found in database (${missing.length}): ${missing.join(", ")}`);
  }
  console.info(
    `Done. ${apply ? "Updated" : "Would update"} ${updated}, unchanged ${unchanged}, conflicts ${conflicts}, missing ${missing.length}.`,
  );
}

void main()
  .then(async () => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    void prisma.$disconnect();
    process.exit(1);
  });
