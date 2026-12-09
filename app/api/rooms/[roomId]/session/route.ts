import { getMoimBoard } from "@/lib/server/board";
import { failureResponse, readJsonBody } from "@/lib/server/http";
import { clearSessionCookie, setSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/session">;

// POST /api/rooms/:roomId/session: Entry with { nickname, pin }.
// 201 created / 200 entered { participant } + session cookie;
// 400 { error: "invalid", errors } | 400 { error: "invalid_json" }
// | 401 { error: "wrong_pin", remainingAttempts }
// | 404 { error: "room_not_found" } | 409 { error: "room_full" }
// | 429 { error: "locked", lockedUntil (ISO) } with Retry-After (seconds).
export async function POST(request: Request, ctx: Context) {
  const { roomId } = await ctx.params;
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;
  const result = await getMoimBoard().enter(roomId, json.body);
  if (!result.ok) return failureResponse(result);
  await setSessionCookie(roomId, result.sessionToken);
  return Response.json(
    { status: result.status, participant: result.participant },
    { status: result.status === "created" ? 201 : 200 },
  );
}

// DELETE /api/rooms/:roomId/session: leave (become a Viewer again). 204.
export async function DELETE(_request: Request, ctx: Context) {
  const { roomId } = await ctx.params;
  await clearSessionCookie(roomId);
  return new Response(null, { status: 204 });
}
