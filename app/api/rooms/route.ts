import { getMoimBoard } from "@/lib/server/board";
import { failureResponse, readJsonBody } from "@/lib/server/http";

// POST /api/rooms: create a room. 201 { roomId }
// | 400 { error: "invalid", errors } | 400 { error: "invalid_json" }.
export async function POST(request: Request) {
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;
  const result = await getMoimBoard().createRoom(json.body);
  if (!result.ok) return failureResponse(result);
  return Response.json({ roomId: result.roomId }, { status: 201 });
}
