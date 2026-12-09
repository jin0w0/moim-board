import { getMoimBoard } from "@/lib/server/board";
import { failureResponse } from "@/lib/server/http";
import { readSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/candidate-dates/[date]">;

// DELETE /api/rooms/:roomId/candidate-dates/:date ("YYYY-MM-DD"): remove the
// date and every Participant's Slots on it as the session's Participant. A
// date the room does not have succeeds unchanged.
// 200 { candidateDates } | 400 { error: "invalid", errors: { date } }
// | 403 { error: "viewer" } | 404 { error: "room_not_found" }
// | 409 { error: "last_date" }.
export async function DELETE(_request: Request, ctx: Context) {
  const { roomId, date } = await ctx.params;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().removeCandidateDate(roomId, sessionToken, date);
  if (!result.ok) return failureResponse(result);
  return Response.json({ candidateDates: result.candidateDates });
}
