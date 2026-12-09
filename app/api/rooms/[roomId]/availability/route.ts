import { getMoimBoard } from "@/lib/server/board";
import { readSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/availability">;

// PUT /api/rooms/:roomId/availability: save availability with
// { slots: { date, startMinute }[] }, replacing all of mine.
// 204 | 400 { error: "invalid_slots" } | 403 { error: "not_a_participant" }.
export async function PUT(request: Request, ctx: Context) {
  const { roomId } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const slots = typeof body === "object" && body !== null ? (body as { slots?: unknown }).slots : undefined;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().saveAvailability(roomId, sessionToken, slots);
  if (result.ok) return new Response(null, { status: 204 });
  switch (result.status) {
    case "invalid":
      return Response.json({ error: "invalid_slots" }, { status: 400 });
    case "viewer":
      return Response.json({ error: "not_a_participant" }, { status: 403 });
  }
}
