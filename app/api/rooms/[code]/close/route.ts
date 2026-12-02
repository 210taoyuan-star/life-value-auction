import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { players, results, rooms } from "../../../../../db/schema";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = (await request.json().catch(() => ({}))) as { hostKey?: string; playerId?: string };
  const db = getDb();
  const [room] = await db.select().from(rooms).where(eq(rooms.id, code.toUpperCase())).limit(1);
  if (!room || room.status !== "auction") return Response.json({ error: "目前沒有進行中的拍賣。" }, { status: 409 });
  const isHost = Boolean(body.hostKey && body.hostKey === room.hostKey);
  if (!isHost) {
    const [requester] = await db.select({ id: players.id }).from(players).where(and(eq(players.id, body.playerId ?? ""), eq(players.roomId, room.id))).limit(1);
    if (!requester) return Response.json({ error: "請重新加入房間。" }, { status: 403 });
    if (!room.deadlineAt || Date.now() < room.deadlineAt) return Response.json({ error: "拍賣時間還沒結束。" }, { status: 409 });
  }
  const [winner] = room.leaderId ? await db.select().from(players).where(and(eq(players.id, room.leaderId), eq(players.roomId, room.id))).limit(1) : [];
  const nextIndex = room.itemIndex + 1;
  const statements = [];
  const now = Date.now();
  statements.push(db.update(rooms).set({
    status: nextIndex >= 12 ? "finished" : "auction",
    itemIndex: nextIndex,
    currentPrice: 0,
    leaderId: null,
    deadlineAt: nextIndex >= 12 ? null : now + 20_000,
    hardDeadlineAt: nextIndex >= 12 ? null : now + 150_000,
    version: room.version + 1,
  }).where(and(eq(rooms.id, room.id), eq(rooms.version, room.version))).returning({ id: rooms.id }));
  if (winner) {
    statements.push(db.update(players).set({ remaining: winner.remaining - room.currentPrice, spent: winner.spent + room.currentPrice }).where(eq(players.id, winner.id)));
  }
  statements.push(db.insert(results).values({ roomId: room.id, itemIndex: room.itemIndex, winnerId: winner?.id ?? null, winnerName: winner?.name ?? null, price: winner ? room.currentPrice : 0 }));
  await db.batch(statements as [typeof statements[number], ...typeof statements[number][]]);
  return Response.json({ ok: true, finished: nextIndex >= 12 });
}
