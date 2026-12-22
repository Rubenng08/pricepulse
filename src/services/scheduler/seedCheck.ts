import { prisma } from "@/lib/prisma";

/**
 * Guard used by the worker: seed the demo dataset only when the DB is empty,
 * so `npm run worker` works on a fresh clone without external services.
 */
export async function seedIfEmpty(): Promise<boolean> {
  const count = await prisma.monitor.count();
  if (count > 0) return false;
  const { seed } = await import("../../../prisma/seed");
  await seed();
  return true;
}
