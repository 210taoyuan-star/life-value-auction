import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { rooms } from "../../../../../db/schema";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = (await request.json().catch(() => ({}))) as { hostKey?: string };
  const db = getDb();
  const [room] = await db.select().from(rooms).where(eq(rooms.id, code.toUpperCase())).limit(1);
  if (!room) return Response.json({ error: "找不到這個房間。" }, { status: 404 });
  if (body.hostKey !== room.hostKey) return Response.json({ error: "只有主持人可以開始預算分配。" }, { status: 403 });
  if (room.status !== "lobby") return Response.json({ error: "預算分配已開始。" }, { status: 409 });
  const updated = await db.update(rooms).set({ status: "allocation", version: room.version + 1 })
    .where(and(eq(rooms.id, room.id), eq(rooms.version, room.version))).returning({ id: rooms.id });
  if (!updated.length) return Response.json({ error: "房間狀態已更新，請重新整理。" }, { status: 409 });
  return Response.json({ ok: true });
}
