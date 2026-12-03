"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ITEMS } from "../lib/items";

declare global {
  interface Window {
    __GAME_API_BASE_URL__?: string;
  }
}

type Player = { id: string; name: string; remaining: number; spent: number; isHost: boolean; ready: boolean };
type RoomState = {
  room: { code: string; status: "lobby" | "allocation" | "auction" | "finished"; itemIndex: number; currentPrice: number; leaderId: string | null; leaderName: string | null; deadlineAt: number | null; hardDeadlineAt: number | null; version: number; item: (typeof ITEMS)[number] | null };
  players: Player[];
  allocation: number[] | null;
  results: { itemIndex: number; winnerId: string | null; winnerName: string | null; price: number }[];
  items: typeof ITEMS;
};
const money = (value: number) => `${(value / 10_000).toLocaleString("zh-TW")} 萬`;
function apiUrl(path: string) {
  const base = typeof window === "undefined" ? "" : window.__GAME_API_BASE_URL__ ?? "";
  return `${base}${path}`;
}
function homePath() {
  return window.location.pathname.startsWith("/life-value-auction") ? "/life-value-auction/" : "/";
}
async function readJson<T extends object>(response: Response): Promise<T & { error?: string }> {
  return response.json() as Promise<T & { error?: string }>;
}

export default function Home() {
  const [name, setName] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState("");
  const [playerId, setPlayerId] = useState("");
  const [hostKey, setHostKey] = useState("");
  const [game, setGame] = useState<RoomState | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());
  const closeAttempt = useRef(false);
  const [allocations, setAllocations] = useState<number[]>(Array(12).fill(0));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invitedCode = params.get("room")?.toUpperCase() ?? "";
    if (invitedCode) {
      setCodeInput(invitedCode);
      const savedPlayer = localStorage.getItem(`life-auction:${invitedCode}:player`) ?? "";
      const savedHost = localStorage.getItem(`life-auction:${invitedCode}:host`) ?? "";
      if (savedPlayer) {
        setCode(invitedCode);
        setPlayerId(savedPlayer);
        setHostKey(savedHost);
      }
    }
    setName(localStorage.getItem("life-auction:name") ?? "");
  }, []);

  const refresh = useCallback(async () => {
    if (!code) return;
    try {
      const response = await fetch(apiUrl(`/api/rooms/${code}?playerId=${encodeURIComponent(playerId)}`), { cache: "no-store" });
      const data = await readJson<RoomState>(response);
      if (!response.ok) throw new Error(data.error ?? "無法讀取房間");
      setGame(data);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "連線中斷，請稍後再試。");
    }
  }, [code, playerId]);

  const savedAllocationKey = game?.allocation?.join(",") ?? "none";
  useEffect(() => {
    if (game?.allocation) setAllocations(game.allocation.map((amount) => amount / 10_000));
    else if (game?.room.status === "allocation") setAllocations(Array(12).fill(0));
  }, [savedAllocationKey, game?.room.status]);

  useEffect(() => {
    if (!code) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 1000);
    return () => window.clearInterval(timer);
  }, [code, refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const room = game?.room;
    if (!code || room?.status !== "auction" || !room.deadlineAt || !playerId) return;
    closeAttempt.current = false;
    const timer = window.setTimeout(async () => {
      if (closeAttempt.current) return;
      closeAttempt.current = true;
      try {
        const response = await fetch(apiUrl(`/api/rooms/${code}/close`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerId }),
        });
        if (!response.ok && response.status !== 409) closeAttempt.current = false;
      } catch {
        closeAttempt.current = false;
      } finally {
        await refresh();
      }
    }, Math.max(0, room.deadlineAt - Date.now()) + 100);
    return () => window.clearTimeout(timer);
  }, [code, game?.room.deadlineAt, game?.room.status, game?.room.version, playerId, refresh]);

  const isHost = Boolean(hostKey && game?.players.some((player) => player.id === playerId && player.isHost));
  const me = useMemo(() => game?.players.find((player) => player.id === playerId), [game, playerId]);
  const isLeader = game?.room.leaderId === playerId;

  function rememberIdentity(roomCode: string, id: string, secret = "") {
    localStorage.setItem("life-auction:name", name.trim());
    localStorage.setItem(`life-auction:${roomCode}:player`, id);
    if (secret) localStorage.setItem(`life-auction:${roomCode}:host`, secret);
    setCode(roomCode);
    setPlayerId(id);
    setHostKey(secret);
    setNotice("");
  }

  async function createRoom() {
    if (!name.trim()) return setNotice("先輸入你的暱稱，再建立房間。");
    setBusy(true);
    try {
      const response = await fetch(apiUrl("/api/rooms"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const data = await readJson<{ code: string; hostKey: string; playerId: string }>(response);
      if (!response.ok) throw new Error(data.error ?? "建立房間失敗");
      rememberIdentity(data.code, data.playerId, data.hostKey);
      window.history.replaceState({}, "", `?room=${data.code}`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "建立房間失敗。" ); }
    finally { setBusy(false); }
  }

  async function joinRoom() {
    if (!name.trim()) return setNotice("先輸入你的暱稱。");
    const roomCode = codeInput.trim().toUpperCase();
    if (roomCode.length < 4) return setNotice("請輸入正確的房間代碼。");
    setBusy(true);
    try {
      const response = await fetch(apiUrl(`/api/rooms/${roomCode}`), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const data = await readJson<{ code: string; playerId: string }>(response);
      if (!response.ok) throw new Error(data.error ?? "加入房間失敗");
      rememberIdentity(data.code, data.playerId);
      window.history.replaceState({}, "", `?room=${data.code}`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "加入房間失敗。" ); }
    finally { setBusy(false); }
  }

  async function hostAction(action: "allocation" | "start" | "close" | "restart") {
    setBusy(true);
    try {
      const response = await fetch(apiUrl(`/api/rooms/${code}/${action}`), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hostKey }) });
      const data = await readJson<Record<string, never>>(response);
      if (!response.ok) throw new Error(data.error ?? "操作失敗");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "操作失敗。" ); }
    finally { setBusy(false); }
  }

  async function saveAllocation() {
    if (allocations.reduce((sum, amount) => sum + amount, 0) !== 100) return;
    setBusy(true);
    try {
      const response = await fetch(apiUrl(`/api/rooms/${code}/allocate`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId, amounts: allocations.map((amount) => amount * 10_000) }),
      });
      const data = await readJson<Record<string, never>>(response);
      if (!response.ok) throw new Error(data.error ?? "儲存分配失敗");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "儲存分配失敗。"); }
    finally { setBusy(false); }
  }

  function setAllocation(index: number, value: string) {
    const amount = Math.min(100, Math.max(0, Number.parseInt(value || "0", 10) || 0));
    setAllocations((current) => current.map((item, itemIndex) => itemIndex === index ? amount : item));
  }

  async function placeBid(increment: 10_000 | 20_000) {
    if (!playerId) return;
    setBusy(true);
    try {
      const response = await fetch(apiUrl(`/api/rooms/${code}/bid`), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ playerId, increment }) });
      const data = await readJson<Record<string, never>>(response);
      if (!response.ok) throw new Error(data.error ?? "出價失敗");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "出價失敗。" ); await refresh(); }
    finally { setBusy(false); }
  }

  async function copyInvite() {
    const inviteUrl = new URL(homePath(), window.location.origin);
    inviteUrl.searchParams.set("room", code);
    const invite = inviteUrl.toString();
    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { setNotice(`請複製這個房間連結：${invite}`); }
  }

  function exitGame() {
    const confirmed = window.confirm("確定要退出遊戲並返回首頁嗎？\n你的玩家資料會保留在房間，之後可透過邀請連結重新加入。");
    if (!confirmed) return;
    setCode("");
    setPlayerId("");
    setHostKey("");
    setCodeInput("");
    setGame(null);
    setNotice("");
    window.history.replaceState({}, "", homePath());
  }

  if (code && !game) return <main className="app-shell centered"><section className="panel loading-panel"><span className="sparkle">✦</span><h1>正在連接遊戲房間</h1><p>{notice || `房間代碼 ${code}`}</p><button className="button secondary" onClick={() => { setCode(""); setGame(null); }}>返回首頁</button></section></main>;

  if (!game) return (
    <main className="app-shell">
      <div className="topline"><span className="brand-mark">人生拍賣會</span><span className="duration">小家互動遊戲 · 最長約 35 分鐘</span></div>
      <section className="welcome-grid">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" />今天，你最想買下什麼人生？</div>
          <h1>人生價值<br /><em>拍賣會</em></h1>
          <p className="hero-description">每個人有 100 萬元，競標 12 種人生願望。預算有限，選擇會說出你最珍惜的事。</p>
          <div className="hero-note"><span className="note-icon">✦</span><span>沒有標準答案，只有屬於你的優先順序。</span></div>
        </div>
        <section className="panel entry-panel">
          <label className="field-label" htmlFor="player-name">你的暱稱</label>
          <input id="player-name" className="text-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={20} placeholder="例如：威榕" autoComplete="nickname" />
          <button className="button primary full" onClick={createRoom} disabled={busy}>{busy ? "正在建立…" : "建立新房間"}</button>
          <div className="divider"><span>或加入朋友的房間</span></div>
          <label className="field-label" htmlFor="room-code">房間代碼</label>
          <div className="join-row"><input id="room-code" className="text-input code-input" value={codeInput} onChange={(event) => setCodeInput(event.target.value.toUpperCase())} maxLength={6} placeholder="輸入 6 碼" /><button className="button dark" onClick={joinRoom} disabled={busy}>加入</button></div>
          {notice && <p className="notice" role="alert">{notice}</p>}
          <p className="privacy-note">加入後，主持人會分享邀請連結給 LINE 群組。</p>
        </section>
      </section>
      <section className="how-section"><div><span className="step-no">01</span><strong>加入同一個房間</strong><p>主持人建立房間，把連結貼到 LINE。</p></div><div><span className="step-no">02</span><strong>領取人生預算</strong><p>每人起始金額 100 萬元。</p></div><div><span className="step-no">03</span><strong>為重視的願望出價</strong><p>可選擇加價 1 萬或 2 萬。</p></div></section>
      <footer className="site-footer"><span>一場關於選擇與珍惜的對話</span><span>價值沒有標準答案</span></footer>
    </main>
  );

  const current = game.room.item;
  const currentIndex = game.room.itemIndex;
  const progress = Math.min((currentIndex / 12) * 100, 100);
  const allocationTotal = allocations.reduce((sum, amount) => sum + amount, 0);
  const everyoneReady = game.players.length >= 2 && game.players.every((player) => player.ready);
  return (
    <main className="app-shell game-shell">
      <div className="topline game-topline"><button className="wordmark-button" onClick={() => { setCode(""); setGame(null); window.history.replaceState({}, "", homePath()); }}>人生價值拍賣會</button><div className="room-pill"><span className="live-dot" />房間 {game.room.code}</div><div className="game-actions"><button className="share-button" onClick={copyInvite}>{copied ? "已複製連結" : "邀請朋友"}</button><button className="exit-button" onClick={exitGame}>退出遊戲</button></div></div>
      <div className="game-layout">
        <section className="main-game">
          {game.room.status === "lobby" && <section className="panel lobby-panel">
            <div className="status-label"><span className="status-circle waiting" />等待大家加入</div>
            <h1>準備好開始了嗎？</h1>
            <p className="lobby-copy">把邀請連結貼到 LINE 群組，大家輸入暱稱加入同一個房間。</p>
            <button className="button outline" onClick={copyInvite}>{copied ? "連結已複製" : "複製邀請連結"}</button>
            <div className="lobby-divider" />
            <div className="lobby-stats"><div><strong>{game.players.length}</strong><span>位玩家</span></div><div><strong>100 萬</strong><span>每人預算</span></div><div><strong>12 項</strong><span>人生願望</span></div></div>
            <div className="rules-note">每項先倒數 20 秒；最後 5 秒有人加價，就再延長 5 秒，單項最長 150 秒。可選擇加價 1 萬或 2 萬。</div>
            {isHost ? <button className="button primary full start-button" onClick={() => hostAction("allocation")} disabled={busy || game.players.length < 2}>{game.players.length < 2 ? "等朋友加入後開始" : "大家到齊了，開始分配預算"}</button> : <p className="waiting-copy">等大家加入後，主持人會開始預算分配。</p>}
            {notice && <p className="notice" role="alert">{notice}</p>}
          </section>}

          {game.room.status === "allocation" && <section className="panel allocation-panel">
            <div className="status-label"><span className="status-circle waiting" />預算分配</div>
            <h1>把 100 萬分給你重視的人生</h1>
            <p className="allocation-intro">請分配 12 項願望的預算，總額要剛好 100 萬。拍賣開始前，朋友仍可透過房間連結加入；新加入的人也要完成分配，主持人才可以開始拍賣。</p>
            <button className="button outline" onClick={copyInvite}>{copied ? "連結已複製" : "邀請朋友加入"}</button>
            <p className="allocation-intro">這份計畫不會限制你之後出價；拍賣結束後，可以比較計畫和實際選擇。</p>
            <div className="allocation-tools"><button className="button outline" onClick={() => setAllocations(Array.from({ length: 12 }, (_, index) => index < 4 ? 9 : 8))}>平均分配</button><button className="button text-button" onClick={() => setAllocations(Array(12).fill(0))}>清除重填</button></div>
            <div className="allocation-list">{ITEMS.map((item, index) => <label className="allocation-item" key={item.value}>
              <span className="allocation-index">{String(index + 1).padStart(2, "0")}</span>
              <span className="allocation-copy"><small>{item.value}</small><strong>{item.title}</strong></span>
              <span className="amount-field"><input type="number" min="0" max="100" step="1" inputMode="numeric" value={allocations[index]} onChange={(event) => setAllocation(index, event.target.value)} aria-label={`分配給「${item.title}」的預算，單位萬元`} /><span>萬</span></span>
            </label>)}</div>
            <div className="allocation-total"><div className="allocation-total-label"><span>已分配</span><strong className={allocationTotal === 100 ? "total-complete" : allocationTotal > 100 ? "total-over" : ""}>{allocationTotal} / 100 萬</strong></div><div className="allocation-progress"><span style={{ width: `${Math.min(allocationTotal, 100)}%` }} /></div><p>{allocationTotal === 100 ? "剛好分配完畢，可以送出。" : allocationTotal > 100 ? `超出 ${allocationTotal - 100} 萬，請調整金額。` : `還有 ${100 - allocationTotal} 萬尚未分配。`}</p></div>
            <button className="button primary full start-button" onClick={saveAllocation} disabled={busy || allocationTotal !== 100}>{busy ? "儲存中…" : me?.ready ? "更新我的預算分配" : "送出我的預算分配"}</button>
            {me?.ready && <p className="saved-note">你的分配已儲存。{isHost && !everyoneReady ? "等其他玩家完成後，就可以開始拍賣。" : ""}</p>}
            {isHost && <div className="host-start"><p>{everyoneReady ? "所有玩家都已完成分配，可以開始拍賣。" : `已完成 ${game.players.filter((player) => player.ready).length} / ${game.players.length} 人`}</p><button className="button dark full" onClick={() => hostAction("start")} disabled={busy || !everyoneReady}>開始拍賣</button></div>}
            {!isHost && <p className="waiting-copy">送出後，等所有人完成預算分配，主持人就會開始拍賣。</p>}
            {notice && <p className="notice" role="alert">{notice}</p>}
          </section>}

          {game.room.status === "auction" && current && <>
            <div className="auction-meta"><div className="status-label"><span className="status-circle live" />正在拍賣</div><span className="round-number">第 {currentIndex + 1} 項 <span>/ 12</span></span></div>
            <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
            <section className="item-card">
              <div className="item-kicker">人生願望 · {current.value}</div>
              <div className="item-number">{String(currentIndex + 1).padStart(2, "0")}</div>
              <h1>{current.title}</h1>
              <div className="auction-price"><span>目前最高價</span><strong>{game.room.currentPrice ? money(game.room.currentPrice) : "尚未有人出價"}</strong>{game.room.leaderName && <small>由 {game.room.leaderName} 領先</small>}</div>
              <div className="timer-row"><strong>{Math.ceil(Math.max(0, (game.room.deadlineAt ?? now) - now) / 1000)} 秒</strong><span>本項剩餘時間</span><small>最後 5 秒有人加價會延長 5 秒，單項最多 2 分 30 秒</small></div>
              <div className="bid-actions"><button className={`button bid-button ${isLeader ? "bid-disabled" : ""}`} onClick={() => placeBid(10_000)} disabled={busy || isLeader || !me || me.remaining < game.room.currentPrice + 10_000}>{busy ? "送出中…" : isLeader ? "你目前領先" : `加價 1 萬 · ${money(game.room.currentPrice + 10_000)}`}</button><button className={`button bid-button bid-button-secondary ${isLeader ? "bid-disabled" : ""}`} onClick={() => placeBid(20_000)} disabled={busy || isLeader || !me || me.remaining < game.room.currentPrice + 20_000}>{busy ? "送出中…" : isLeader ? "你目前領先" : `加價 2 萬 · ${money(game.room.currentPrice + 20_000)}`}</button></div>
              {isHost && <div className="host-control"><p>倒數結束會自動成交；若無人出價，系統會自動跳過。</p></div>}
              {me && <p className="my-budget">我的預算 <strong>{money(me.remaining)}</strong></p>}
            </section>
            <div className="game-tip">可以自由選擇要不要競標，也可以把預算留給下一個願望。</div>
            {notice && <p className="notice" role="alert">{notice}</p>}
          </>}

          {game.room.status === "finished" && <section className="panel finish-panel">
            <div className="finish-icon">✦</div><div className="eyebrow">拍賣結束</div><h1>你最珍惜的，<br />已經浮現。</h1><p>看看大家最後把預算花在哪些人生願望上，然後分享你做選擇時的想法。</p>
            <div className="final-results"><strong className="overview-title">拍賣得標總覽</strong><div className="overview-head"><span>人生項目</span><span>得標者</span><span>成交金額</span></div>{ITEMS.map((item, index) => { const result = game.results.find((entry) => entry.itemIndex === index); return <div className="overview-row" key={item.value}><span className="overview-item"><small>{item.value}</small><strong>{item.title}</strong></span><span>{result?.winnerName ?? "未成交"}</span><strong>{result?.winnerName ? money(result.price) : "—"}</strong></div>; })}</div>
            {game.allocation && <div className="private-plan"><strong>我的預算計畫與實際選擇</strong>{ITEMS.map((item, index) => { const result = game.results.find((entry) => entry.itemIndex === index); const actual = result?.winnerId === playerId ? result.price : 0; return <div className="plan-row" key={item.value}><span>{item.value}</span><span>計畫 {money(game.allocation?.[index] ?? 0)}</span><strong>實際 {money(actual)}</strong></div>; })}</div>}
            <div className="reflection"><strong>一起聊聊</strong><p>你最想買下哪一項？預算有限時，你是怎麼做選擇的？聽完別人的分享，你對彼此多認識了什麼？</p></div>
            {isHost && <div className="restart-action"><p>重新開始會保留目前玩家，並把每個人的預算重設為 100 萬，清除分配與得標結果。</p><button className="button outline full" onClick={() => hostAction("restart")} disabled={busy}>{busy ? "正在重新開始…" : "同一房間重新開始"}</button></div>}
          </section>}
        </section>

        <aside className="players-panel panel"><div className="players-heading"><div><span className="section-label">同房玩家</span><h2>{game.players.length} 人加入</h2></div><span className="people-icon">♧</span></div>
          <div className="players-list">{game.players.map((player, index) => <div className={`player-row ${player.id === game.room.leaderId && game.room.status === "auction" ? "is-leading" : ""}`} key={player.id}><span className={`avatar avatar-${index % 5}`}>{player.name.trim().slice(0, 1)}</span><div className="player-info"><strong>{player.name}{player.id === playerId ? "（你）" : ""}</strong><span>{game.room.status === "allocation" ? player.ready ? "已完成分配" : "尚未分配" : player.isHost ? "主持人" : player.id === game.room.leaderId && game.room.status === "auction" ? "目前領先" : "參與者"}</span></div><div className="player-money"><strong>{money(player.remaining)}</strong><span>{game.room.status === "allocation" ? "遊戲預算" : "剩餘預算"}</span></div></div>)}</div>
          <div className="budget-footnote"><span>每人起始預算</span><strong>100 萬</strong></div>
        </aside>
      </div>
      <footer className="site-footer game-footer"><span>尊重每一個人的選擇</span><span>房間 {game.room.code}</span></footer>
    </main>
  );
}
