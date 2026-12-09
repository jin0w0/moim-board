import { getMoimBoard } from "@/lib/server/board";
import { bodyField, failureResponse, readJsonBody } from "@/lib/server/http";
import { readSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]">;

// PATCH /api/rooms/:roomId: change the room's { title } as the session's
// Participant; last write wins.
// 200 { room } | 400 { error: "invalid", errors: { title } } | 400 { error: "invalid_json" }
// | 403 { error: "viewer" } | 404 { error: "room_not_found" }.
export async function PATCH(request: Request, ctx: Context) {
  const { roomId } = await ctx.params;
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().renameRoom(
    roomId,
    sessionToken,
    bodyField(json.body, "title"),
  );
  if (!result.ok) return failureResponse(result);
  return Response.json({ room: result.room });
}
