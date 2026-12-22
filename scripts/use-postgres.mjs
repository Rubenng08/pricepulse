// Switch the Prisma datasource provider between sqlite and postgresql.
// Usage: node scripts/use-postgres.mjs postgresql   (or `npm run db:pg`)
//        node scripts/use-postgres.mjs sqlite       (or `npm run db:sqlite`)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const schemaPath = join(root, "prisma", "schema.prisma");
const target = process.argv[2] === "sqlite" ? "sqlite" : "postgresql";

let schema = readFileSync(schemaPath, "utf8");
schema = schema.replace(/provider = "(sqlite|postgresql)"(\s*\/\/.*)?/, `provider = "${target}"`);
writeFileSync(schemaPath, schema);
console.log(`✔ Prisma datasource provider set to "${target}"`);
if (target === "postgresql") {
  console.log("  Make sure DATABASE_URL points at a PostgreSQL instance (see .env.example).");
}
