import "server-only";
import { cookies } from "next/headers";

/**
 * The per-room session cookie. Its value is the opaque session token from
 * `board.enter`; only the application module can verify it, so callers just
 * pass it along (`board.getRoomView(roomId, token)`, later use cases).
 */
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function sessionCookieName(roomId: string): string {
  return `moim_session_${roomId}`;
}

/** The session token for this room, if the browser sent one. */
export async function readSessionCookie(roomId: string): Promise<string | undefined> {
  return (await cookies()).get(sessionCookieName(roomId))?.value;
}

/** Route Handlers / Server Functions only: cookies can't be set while rendering. */
export async function setSessionCookie(roomId: string, token: string): Promise<void> {
  (await cookies()).set(sessionCookieName(roomId), token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: SESSION_MAX_AGE_SECONDS,
    path: "/",
  });
}

/** Route Handlers / Server Functions only. Turns the caller back into a Viewer. */
export async function clearSessionCookie(roomId: string): Promise<void> {
  (await cookies()).delete({
    name: sessionCookieName(roomId),
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
  });
}
