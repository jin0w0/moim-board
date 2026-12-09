import type { Db } from "@/lib/db/types";

/** Returns the current instant. Injected so tests can fix and advance time. */
export type Clock = () => Date;

/** Dependencies every use case receives. */
export type Deps = {
  db: Db;
  clock: Clock;
  /** HMAC secret for session tokens. */
  sessionSecret: string;
};

/** The transaction handle `deps.db.transaction` passes to its callback. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
