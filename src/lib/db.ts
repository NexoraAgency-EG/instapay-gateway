import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// The query engine starts one thread per processor, which exhausts the process limit of shared hosts.
process.env.TOKIO_WORKER_THREADS ||= "4";

// More than one connection to SQLite stalls under simultaneous writes. See docs/ARCHITECTURE.md.
function sqliteUrl() {
  const url = process.env.DATABASE_URL;
  if (!url?.startsWith("file:") || url.includes("?")) return url;
  return `${url}?connection_limit=1&pool_timeout=20&socket_timeout=20`;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: sqliteUrl(),
    transactionOptions: { maxWait: 20_000, timeout: 20_000 },
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
