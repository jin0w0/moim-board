import { getMoimBoard } from "@/lib/server/board";
import { bodyField, failureResponse, readJsonBody } from "@/lib/server/http";
import { readSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/candidate-dates">;

// POST /api/rooms/:roomId/candidate-dates: add one { date: "YYYY-MM-DD" } to
// the room's Candidate Dates as the session's Participant. An existing date
// succeeds unchanged.
// 200 { candidateDates } | 400 { error: "invalid", errors: { date } }
// | 400 { error: "invalid_json" } | 403 { error: "viewer" }
// | 404 { error: "room_not_found" } | 409 { error: "too_many_dates" }.
export async function POST(request: Request, ctx: Context) {
  const { roomId } = await ctx.params;
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().addCandidateDate(
    roomId,
    sessionToken,
    bodyField(json.body, "date"),
  );
  if (!result.ok) return failureResponse(result);
  return Response.json({ candidateDates: result.candidateDates });
}
