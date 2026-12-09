import { defineConfig } from "drizzle-kit";

// `npm run db:generate` only needs the schema; `npm run db:migrate` applies
// the generated SQL with scripts/migrate.ts (DATABASE_URL from the env).
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
});
