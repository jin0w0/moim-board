import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/**
 * Any Drizzle Postgres database over our schema: neon-serverless in
 * production, PGlite in tests. Only use APIs common to both (no `batch`).
 */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
