import { getMoimBoard } from "@/lib/server/board";
import { readSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/tasks">;

// POST /api/rooms/:roomId/tasks: create a Task with
// { content, assigneeId, dueDate? } as the session's Participant.
// 201 { task } | 400 { errors } | 403 { error: "viewer" } | 404 { error: "room_not_found" }.
export async function POST(request: Request, ctx: Context) {
  const { roomId } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().createTask(roomId, sessionToken, body);
  if (result.ok) return Response.json({ task: result.task }, { status: 201 });
  switch (result.status) {
    case "invalid":
      return Response.json({ errors: result.errors }, { status: 400 });
    case "viewer":
      return Response.json({ error: "viewer" }, { status: 403 });
    case "room_not_found":
      return Response.json({ error: "room_not_found" }, { status: 404 });
  }
}
