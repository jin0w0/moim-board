import { getMoimBoard } from "@/lib/server/board";
import { bodyField, failureResponse, readJsonBody } from "@/lib/server/http";
import { readSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/availability">;

// PUT /api/rooms/:roomId/availability: save availability with
// { slots: { date, startMinute }[] }, replacing all of mine.
// 204 | 400 { error: "invalid" | "invalid_json" } | 403 { error: "viewer" }
// | 404 { error: "room_not_found" }.
export async function PUT(request: Request, ctx: Context) {
  const { roomId } = await ctx.params;
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().saveAvailability(
    roomId,
    sessionToken,
    bodyField(json.body, "slots"),
  );
  if (!result.ok) return failureResponse(result);
  return new Response(null, { status: 204 });
}
