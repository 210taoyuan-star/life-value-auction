import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { players, rooms } from "../../../../../db/schema";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = (await request.json().catch(() => ({}))) as { playerId?: string; increment?: number };
  const db = getDb();
  const [room] = await db.select().from(rooms).where(eq(rooms.id, code.toUpperCase())).limit(1);
  if (!room || room.status !== "auction") return Response.json({ error: "這一項目前不能出價。" }, { status: 409 });
  if (room.itemIndex >= 12) return Response.json({ error: "拍賣已結束。" }, { status: 409 });
  const now = Date.now();
  if (!room.deadlineAt || !room.hardDeadlineAt || now >= room.deadlineAt || now >= room.hardDeadlineAt) {
    return Response.json({ error: "出價時間已結束，這一項即將結標。" }, { status: 409 });
  }
  const [player] = await db.select().from(players).where(eq(players.id, body.playerId ?? "")).limit(1);
  if (!player || player.roomId !== room.id) return Response.json({ error: "請重新加入房間。" }, { status: 403 });
  if (player.id === room.leaderId) return Response.json({ error: "你目前是最高出價者。" }, { status: 409 });
  if (body.increment !== 10_000 && body.increment !== 20_000) return Response.json({ error: "請選擇加價 1 萬或 2 萬。" }, { status: 400 });
  const nextPrice = room.currentPrice + body.increment;
  if (player.remaining < nextPrice) return Response.json({ error: "剩餘預算不足，無法再加價。" }, { status: 409 });
  const deadlineAt = room.deadlineAt - now <= 5_000 ? Math.min(now + 5_000, room.hardDeadlineAt) : room.deadlineAt;
  const updated = await db.update(rooms).set({ currentPrice: nextPrice, leaderId: player.id, deadlineAt, version: room.version + 1 })
    .where(and(eq(rooms.id, room.id), eq(rooms.version, room.version))).returning({ id: rooms.id });
  if (!updated.length) return Response.json({ error: "有人同時出價，畫面已更新，請再試一次。" }, { status: 409 });
  return Response.json({ ok: true, price: nextPrice });
}
