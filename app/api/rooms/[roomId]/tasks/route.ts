import { getMoimBoard } from "@/lib/server/board";
import { failureResponse, readJsonBody } from "@/lib/server/http";
import { readSessionCookie } from "@/lib/server/session";

type Context = RouteContext<"/api/rooms/[roomId]/tasks">;

// POST /api/rooms/:roomId/tasks: create a Task with
// { content, assigneeId, dueDate? } as the session's Participant.
// 201 { task } | 400 { error: "invalid", errors } | 400 { error: "invalid_json" }
// | 403 { error: "viewer" } | 404 { error: "room_not_found" }.
export async function POST(request: Request, ctx: Context) {
  const { roomId } = await ctx.params;
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;
  const sessionToken = await readSessionCookie(roomId);
  const result = await getMoimBoard().createTask(roomId, sessionToken, json.body);
  if (!result.ok) return failureResponse(result);
  return Response.json({ task: result.task }, { status: 201 });
}
