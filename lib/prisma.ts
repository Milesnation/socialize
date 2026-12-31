import "server-only";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";

function createPool() {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new Error("DATABASE_URL is not configured.");
  }
  const connectionString = rawUrl.replace(
    "sslmode=require",
    "sslmode=verify-full"
  );
  const pool = new Pool({
    connectionString,
    max: 10,
  });

  // Prevent idle scale-to-zero disconnects from crashing the process
  pool.on("error", (err) => {
    console.error("[pg pool error]", err.message);
  });

  // Ensure Vercel Fluid compute cleanly manages idle pool connections
  attachDatabasePool(pool);
  return pool;
}

const PRISMA_SCHEMA_VERSION = 5;

const globalForPrisma = globalThis as unknown as {
  pgPool?: Pool;
  prisma?: PrismaClient;
  prismaSchemaVersion?: number;
};

export const pgPool = globalForPrisma.pgPool ?? createPool();

export const prisma =
  globalForPrisma.prisma &&
  globalForPrisma.prismaSchemaVersion === PRISMA_SCHEMA_VERSION
    ? globalForPrisma.prisma
    : new PrismaClient({
        adapter: new PrismaPg(pgPool),
      });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.pgPool = pgPool;
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaSchemaVersion = PRISMA_SCHEMA_VERSION;
}
