import { getMoimBoard } from "@/lib/server/board";

// POST /api/rooms: create a room. 201 { roomId } or 400 { errors }.
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const result = await getMoimBoard().createRoom(body);
  if (!result.ok) return Response.json({ errors: result.errors }, { status: 400 });
  return Response.json({ roomId: result.roomId }, { status: 201 });
}
