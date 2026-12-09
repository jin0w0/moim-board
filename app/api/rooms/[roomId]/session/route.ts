import { getMoimBoard } from "@/lib/server/board";
import { clearSessionCookie, setSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/session">;

// POST /api/rooms/:roomId/session: Entry with { nickname, pin }.
// 201 created / 200 entered { participant } + session cookie;
// 400 { errors } | 401 { error: "wrong_pin" } | 404 { error: "room_not_found" }.
export async function POST(request: Request, ctx: Context) {
  const { roomId } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const result = await getMoimBoard().enter(roomId, body);
  if (result.ok) {
    await setSessionCookie(roomId, result.sessionToken);
    return Response.json(
      { status: result.status, participant: result.participant },
      { status: result.status === "created" ? 201 : 200 },
    );
  }
  switch (result.status) {
    case "invalid":
      return Response.json({ errors: result.errors }, { status: 400 });
    case "room_not_found":
      return Response.json({ error: "room_not_found" }, { status: 404 });
    case "wrong_pin":
      return Response.json({ error: "wrong_pin" }, { status: 401 });
  }
}

// DELETE /api/rooms/:roomId/session: leave (become a Viewer again). 204.
export async function DELETE(_request: Request, ctx: Context) {
  const { roomId } = await ctx.params;
  await clearSessionCookie(roomId);
  return new Response(null, { status: 204 });
}
