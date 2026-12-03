import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { players, results, rooms } from "../../../../db/schema";
import { ITEMS } from "../../../../lib/items";

type Context = { params: Promise<{ code: string }> };

export async function POST(request: Request, { params }: Context) {
  const { code } = await params;
  const body = (await request.json().catch(() => ({}))) as { name?: string };
  const name = body.name?.trim().slice(0, 20);
  if (!name) return Response.json({ error: "請輸入暱稱。" }, { status: 400 });
  const db = getDb();
  const roomId = code.toUpperCase();
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
  if (!room) return Response.json({ error: "找不到這個房間，請確認房間代碼。" }, { status: 404 });
  const playerId = crypto.randomUUID();
  // Insert only while the room is still accepting players. The status and capacity
  // checks happen in the same statement so a join cannot slip into a live auction.
  const inserted = await db.insert(players).select(db.select({
    id: sql<string>`${playerId}`,
    roomId: rooms.id,
    name: sql<string>`${name}`,
    remaining: sql<number>`1000000`,
    spent: sql<number>`0`,
    isHost: sql<number>`0`,
    allocationJson: sql<string | null>`NULL`,
  }).from(rooms).where(and(
    eq(rooms.id, roomId),
    inArray(rooms.status, ["lobby", "allocation"]),
    sql`(SELECT COUNT(*) FROM players WHERE room_id = ${roomId}) < 30`,
  )).limit(1)).returning({ id: players.id });
  if (!inserted.length) {
    const [latestRoom] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
    if (!latestRoom) return Response.json({ error: "找不到這個房間，請確認房間代碼。" }, { status: 404 });
    if (!["lobby", "allocation"].includes(latestRoom.status)) return Response.json({ error: "拍賣已開始，暫時不能加入。" }, { status: 409 });
    return Response.json({ error: "房間已滿，最多 30 人。" }, { status: 409 });
  }
  return Response.json({ code: room.id, playerId }, { status: 201 });
}

export async function GET(request: Request, { params }: Context) {
  const { code } = await params;
  const db = getDb();
  const [room] = await db.select().from(rooms).where(eq(rooms.id, code.toUpperCase())).limit(1);
  if (!room) return Response.json({ error: "找不到這個房間。" }, { status: 404 });
  const [members, auctionResults] = await Promise.all([
    db.select().from(players).where(eq(players.roomId, room.id)),
    db.select().from(results).where(eq(results.roomId, room.id)).orderBy(asc(results.itemIndex)),
  ]);
  const playerId = new URL(request.url).searchParams.get("playerId");
  const self = members.find((member) => member.id === playerId);
  const leader = members.find((member) => member.id === room.leaderId);
  return Response.json({
    room: {
      code: room.id,
      status: room.status,
      itemIndex: room.itemIndex,
      currentPrice: room.currentPrice,
      leaderId: room.leaderId,
      leaderName: leader?.name ?? null,
      deadlineAt: room.deadlineAt,
      hardDeadlineAt: room.hardDeadlineAt,
      version: room.version,
      item: room.status === "auction" ? ITEMS[room.itemIndex] ?? null : null,
    },
    players: members.map(({ id, name, remaining, spent, isHost, allocationJson }) => ({ id, name, remaining, spent, isHost: Boolean(isHost), ready: Boolean(allocationJson) })),
    allocation: self?.allocationJson ? JSON.parse(self.allocationJson) as number[] : null,
    results: auctionResults.map((result) => ({ itemIndex: result.itemIndex, winnerId: result.winnerId, winnerName: result.winnerName, price: result.price })),
    items: ITEMS,
  });
}
