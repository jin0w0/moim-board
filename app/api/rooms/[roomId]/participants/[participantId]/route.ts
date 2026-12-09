import { getMoimBoard } from "@/lib/server/board";
import { failureResponse } from "@/lib/server/http";
import { clearSessionCookie, readSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/participants/[participantId]">;

// DELETE /api/rooms/:roomId/participants/:participantId: Participant Removal
// as the session's Participant (themself included; removing themself also
// clears this room's session cookie). 204 | 403 { error: "viewer" }
// | 404 { error: "room_not_found" | "participant_not_found" }
// | 409 { error: "has_tasks", taskCount }.
export async function DELETE(_request: Request, ctx: Context) {
  const { roomId, participantId } = await ctx.params;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().removeParticipant(roomId, sessionToken, participantId);
  if (!result.ok) return failureResponse(result);
  if (result.removedSelf) await clearSessionCookie(roomId);
  return new Response(null, { status: 204 });
}
