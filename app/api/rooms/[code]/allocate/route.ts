import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { players, rooms } from "../../../../../db/schema";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = (await request.json().catch(() => ({}))) as { playerId?: string; amounts?: unknown };
  if (!Array.isArray(body.amounts) || body.amounts.length !== 12 || body.amounts.some((value) => !Number.isInteger(value) || Number(value) < 0)) {
    return Response.json({ error: "請為 12 個項目輸入整數金額。" }, { status: 400 });
  }
  const amounts = body.amounts as number[];
  if (amounts.reduce((sum, value) => sum + value, 0) !== 1_000_000) {
    return Response.json({ error: "12 項預算分配總和必須剛好是 100 萬元。" }, { status: 400 });
  }
  const db = getDb();
  const [room] = await db.select().from(rooms).where(eq(rooms.id, code.toUpperCase())).limit(1);
  if (!room || room.status !== "allocation") return Response.json({ error: "目前不是預算分配階段。" }, { status: 409 });
  const updated = await db.update(players).set({ allocationJson: JSON.stringify(amounts) })
    .where(and(eq(players.id, body.playerId ?? ""), eq(players.roomId, room.id))).returning({ id: players.id });
  if (!updated.length) return Response.json({ error: "找不到你的玩家資料，請重新加入房間。" }, { status: 403 });
  return Response.json({ ok: true });
}
