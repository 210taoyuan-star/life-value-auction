import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { players, rooms } from "../../../../../db/schema";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = (await request.json().catch(() => ({}))) as { hostKey?: string };
  const db = getDb();
  const [room] = await db.select().from(rooms).where(eq(rooms.id, code.toUpperCase())).limit(1);
  if (!room) return Response.json({ error: "找不到這個房間。" }, { status: 404 });
  if (!body.hostKey || body.hostKey !== room.hostKey) return Response.json({ error: "只有主持人可以開始。" }, { status: 403 });
  if (room.status !== "allocation") return Response.json({ error: "請先完成預算分配。" }, { status: 409 });
  const members = await db.select().from(players).where(eq(players.roomId, room.id));
  if (members.length < 2 || members.some((member) => !member.allocationJson)) return Response.json({ error: "請等所有玩家完成預算分配後再開始。" }, { status: 409 });
  const now = Date.now();
  const updated = await db.update(rooms).set({ status: "auction", deadlineAt: now + 20_000, hardDeadlineAt: now + 150_000, version: room.version + 1 })
    .where(and(eq(rooms.id, room.id), eq(rooms.version, room.version))).returning({ id: rooms.id });
  if (!updated.length) return Response.json({ error: "房間狀態已更新，請重新整理。" }, { status: 409 });
  return Response.json({ ok: true });
}
