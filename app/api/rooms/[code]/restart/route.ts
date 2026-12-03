import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { players, results, rooms } from "../../../../../db/schema";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = (await request.json().catch(() => ({}))) as { hostKey?: string };
  const db = getDb();
  const [room] = await db.select().from(rooms).where(eq(rooms.id, code.toUpperCase())).limit(1);
  if (!room) return Response.json({ error: "找不到這個房間。" }, { status: 404 });
  if (!body.hostKey || body.hostKey !== room.hostKey) return Response.json({ error: "只有主持人可以重新開始。" }, { status: 403 });
  if (room.status !== "finished") return Response.json({ error: "請在拍賣結束後重新開始。" }, { status: 409 });

  await db.batch([
    db.update(rooms).set({
      status: "allocation",
      itemIndex: 0,
      currentPrice: 0,
      leaderId: null,
      deadlineAt: null,
      hardDeadlineAt: null,
      version: room.version + 1,
    }).where(and(eq(rooms.id, room.id), eq(rooms.version, room.version))),
    db.update(players).set({ remaining: 1_000_000, spent: 0, allocationJson: null }).where(eq(players.roomId, room.id)),
    db.delete(results).where(eq(results.roomId, room.id)),
  ]);
  return Response.json({ ok: true });
}
