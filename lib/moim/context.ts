import type { Db } from "@/lib/db/types";

/** Returns the current instant. Injected so tests can fix and advance time. */
export type Clock = () => Date;

/** Dependencies every use case receives. */
export type Deps = {
  db: Db;
  clock: Clock;
  /** HMAC secret for session tokens (used from ticket 03 on). */
  sessionSecret: string;
};
