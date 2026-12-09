/** Entry protection policy (ADR 0001), shared by the server and the entry form. */

/** Consecutive wrong PINs (per Participant) that lock entry. */
export const MAX_FAILED_ATTEMPTS = 5;
/** How long an entry lock lasts. */
export const LOCK_MINUTES = 5;
/** Most Participants a Room can have; existing ones can always re-enter. */
export const MAX_PARTICIPANTS = 30;
