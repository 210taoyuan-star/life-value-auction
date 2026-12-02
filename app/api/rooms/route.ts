import { eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { players, rooms } from "../../../db/schema";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((byte) => alphabet[byte % alphabet.length]).join("");
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { name?: string };
  const name = body.name?.trim().slice(0, 20);
  if (!name) return Response.json({ error: "請先輸入暱稱。" }, { status: 400 });

  const db = getDb();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeCode();
    const hostKey = crypto.randomUUID();
    const playerId = crypto.randomUUID();
    try {
      await db.insert(rooms).values({ id: code, hostKey, createdAt: Date.now() });
      await db.insert(players).values({ id: playerId, roomId: code, name, isHost: 1 });
      return Response.json({ code, hostKey, playerId }, { status: 201 });
    } catch {
      const exists = await db.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, code)).limit(1);
      if (exists.length) continue;
      return Response.json({ error: "房間建立失敗，請再試一次。" }, { status: 500 });
    }
  }
  return Response.json({ error: "目前無法建立房間，請再試一次。" }, { status: 503 });
}
