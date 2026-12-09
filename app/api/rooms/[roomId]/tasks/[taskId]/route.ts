import { getMoimBoard } from "@/lib/server/board";
import { bodyField, failureResponse, readJsonBody } from "@/lib/server/http";
import { readSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/tasks/[taskId]">;

// PATCH /api/rooms/:roomId/tasks/:taskId: write the target { status }
// (todo | doing | done) as the session's Participant; last write wins.
// 200 { task } | 400 { error: "invalid" | "invalid_json" } | 403 { error: "viewer" }
// | 404 { error: "room_not_found" | "task_not_found" }.
export async function PATCH(request: Request, ctx: Context) {
  const { roomId, taskId } = await ctx.params;
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().setTaskStatus(
    roomId,
    sessionToken,
    taskId,
    bodyField(json.body, "status"),
  );
  if (!result.ok) return failureResponse(result);
  return Response.json({ task: result.task });
}

// DELETE /api/rooms/:roomId/tasks/:taskId: delete the Task as the session's
// Participant. 204 | 403 { error: "viewer" }
// | 404 { error: "room_not_found" | "task_not_found" }.
export async function DELETE(_request: Request, ctx: Context) {
  const { roomId, taskId } = await ctx.params;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().deleteTask(roomId, sessionToken, taskId);
  if (!result.ok) return failureResponse(result);
  return new Response(null, { status: 204 });
}
