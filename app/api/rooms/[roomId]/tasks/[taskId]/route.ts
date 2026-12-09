import { getMoimBoard } from "@/lib/server/board";
import { readSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/tasks/[taskId]">;

// PATCH /api/rooms/:roomId/tasks/:taskId: write the target { status }
// (todo | doing | done) as the session's Participant; last write wins.
// 200 { task } | 400 { error: "invalid_status" } | 403 { error: "viewer" }
// | 404 { error: "room_not_found" | "task_not_found" }.
export async function PATCH(request: Request, ctx: Context) {
  const { roomId, taskId } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const status =
    typeof body === "object" && body !== null ? (body as { status?: unknown }).status : undefined;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().setTaskStatus(roomId, sessionToken, taskId, status);
  if (result.ok) return Response.json({ task: result.task });
  switch (result.status) {
    case "invalid":
      return Response.json({ error: "invalid_status" }, { status: 400 });
    case "viewer":
      return Response.json({ error: "viewer" }, { status: 403 });
    case "room_not_found":
    case "task_not_found":
      return Response.json({ error: result.status }, { status: 404 });
  }
}

// DELETE /api/rooms/:roomId/tasks/:taskId: delete the Task as the session's
// Participant. 204 | 403 { error: "viewer" }
// | 404 { error: "room_not_found" | "task_not_found" }.
export async function DELETE(_request: Request, ctx: Context) {
  const { roomId, taskId } = await ctx.params;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().deleteTask(roomId, sessionToken, taskId);
  if (result.ok) return new Response(null, { status: 204 });
  switch (result.status) {
    case "viewer":
      return Response.json({ error: "viewer" }, { status: 403 });
    case "room_not_found":
    case "task_not_found":
      return Response.json({ error: result.status }, { status: 404 });
  }
}
