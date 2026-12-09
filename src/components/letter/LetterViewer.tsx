"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Music, VolumeX } from "lucide-react";
import { ChristmasCard3D } from "@/components/ChristmasCard3D";
import { EnvelopeScene } from "@/components/envelope/EnvelopeScene";
import { SharePosterButton } from "@/components/share/SharePoster";
import { CARD_ASSETS } from "@/lib/cardAssets";
import { track } from "@/lib/analytics/track";
import { ClickTracker } from "@/lib/analytics/clickClient";
import { lettersApi } from "@/lib/client/lettersApi";
import { hideChristmasLoading } from "@/lib/loadingVeil";
import type { PublicLetter } from "@/lib/letter/model";
import { viewerStage } from "@/lib/letter/viewer";
import { useLetterMusic } from "./useLetterMusic";

/** Longest wait we arm a timer for; beyond it the page simply asks on reload. */
const MAX_TIMER_MS = 24 * 3600_000;

function createOpenRequestId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    // Fall through to a non-cryptographic idempotency key for older embedded browsers.
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function deliverLabelFor(deliverAt: string): string {
  const d = new Date(deliverAt);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/** The recipient's page (spec §5): envelope in transit → break the seal → the card. */
export function LetterViewer({ id }: { id: string }) {
  const [letter, setLetter] = useState<PublicLetter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  /** The seal was broken on this visit: the envelope stays over the card until it has drawn. */
  const [brokeHere, setBrokeHere] = useState(false);
  const [now, setNow] = useState(() => new Date());
  // The card arrives shut, exactly as it left the envelope (envelope spec §5); the recipient opens it.
  const [open, setOpen] = useState(false);
  /** The card has drawn itself under the envelope: the envelope can go. */
  const [cardReady, setCardReady] = useState(false);
  const [opening, setOpening] = useState(false);
  const [openingError, setOpeningError] = useState<string | null>(null);
  const openingRef = useRef(false);
  const openRequestId = useRef<string | null>(null);
  const music = useLetterMusic(letter?.content?.audioUrl);

  const load = useCallback(() => {
    lettersApi
      .getLetter(id)
      .then((l) => {
        setLetter(l);
        setNow(new Date());
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "这封信打不开"));
  }, [id]);
  useEffect(load, [load]);

  const openLetter = useCallback(async () => {
    if (openingRef.current) return;
    openingRef.current = true;
    setOpening(true);
    setOpeningError(null);
    openRequestId.current ??= createOpenRequestId();
    try {
      const openedLetter = await lettersApi.markOpened(id, openRequestId.current);
      setLetter(openedLetter);
      setNow(new Date());
      track("letter_opened");
    } catch (e) {
      const message = e instanceof Error ? e.message : "打开失败，请重试";
      const finalRefusal = /找不到这封信|这封信还在路上|这封信已被寄件人撤回|这封信已达到打开次数上限|这封信已超过有效期/.test(message);
      // Definitive server refusals should show the final state, not an endless retry button.
      // Network/5xx uncertainty keeps this request id so retry remains idempotent.
      setOpeningError(finalRefusal ? null : message);
      lettersApi.getLetter(id).then(setLetter).catch(() => undefined);
    } finally {
      openingRef.current = false;
      setOpening(false);
    }
  }, [id]);

  const stage = letter ? viewerStage(letter, now, broken) : null;

  // Arrives while the page is open: wake up at delivery time and fetch the content.
  useEffect(() => {
    if (!letter || stage !== "transit") return;
    const wait = new Date(letter.deliverAt).getTime() - Date.now();
    if (wait > MAX_TIMER_MS) return;
    const t = setTimeout(() => setNow(new Date()), Math.max(0, wait) + 500);
    return () => clearTimeout(t);
  }, [letter, stage]);
  useEffect(() => {
    if (stage === "refetch") load();
  }, [stage, load]);

  const onOpened = () => {
    setBroken(true);
    setBrokeHere(true);
  };

  if (error) return <Notice title="这封信找不到了" body={error} />;
  if (!letter || !stage || stage === "refetch") return <Notice title="" body="正在取信…" />;
  if (stage === "recalled") return <Notice title="这封信被寄件人收回了" body="也许他们想再写得好一点。" />;
  if (stage === "limit-reached" && !openingError) return <Notice title="这封信已达到打开次数上限" body="寄件人设置的查看次数已经用完，无法再次打开。" />;
  if (stage === "expired" && !openingError) return <Notice title="这封信已超过有效期" body="这封信的查看期限已经结束，原链接不再提供正文。" />;
  if ((stage === "limit-reached" || stage === "expired") && openingError) {
    return (
      <main className="flex h-dvh items-center justify-center bg-[#fbfaf9] px-6 text-center">
        <div className="max-w-sm">
          <h1 className="text-base font-semibold text-stone-900">这次打开没有收到确认</h1>
          <p className="mt-2 text-sm text-stone-500">若刚才的请求已经成功，使用同一次请求重试不会再次扣减次数。</p>
          <p className="mt-2 text-xs text-red-700" role="alert">{openingError}</p>
          <button type="button" onClick={() => void openLetter()} disabled={opening} className="mt-4 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {opening ? "正在重试…" : "重试打开"}
          </button>
        </div>
      </main>
    );
  }

  const content = letter.content;
  const bodyText = content?.elements.find((e) => e.kind === "text" && e.slot === "body") ?? content?.elements.find((e) => e.kind === "text");
  const greeting = bodyText?.kind === "text" ? bodyText.text : null;
  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#fbfaf9] select-none">
      <ClickTracker />
      {/* Each visit starts at the envelope; the server grants the card only after a counted open. */}
      {(stage !== "card" || !content || (brokeHere && !cardReady)) && (
        <div className="absolute inset-0 z-10">
          <EnvelopeScene
            mode={stage === "transit" ? "transit" : "open"}
            envelopeColor={letter.envelopeColor}
            seal={letter.seal}
            coverSrc={CARD_ASSETS[letter.templateId].coverSrc}
            paper={letter.paper}
            deliverLabel={stage === "transit" ? deliverLabelFor(letter.deliverAt) : null}
            // The tap that breaks the seal is the gesture that may start the music.
            onBreak={() => {
              music.start();
              void openLetter();
            }}
            onOpened={onOpened}
            // The recipient meets the envelope first: it, not the card, lifts the loading veil.
            onFirstFrame={hideChristmasLoading}
          />
        </div>
      )}
      {stage === "card" && content && (
        <>
          <ChristmasCard3D
            templateId={content.templateId}
            message=""
            signature=""
            isOpen={open}
            isPaused={false}
            flyIn={false}
            elements={content.elements}
            paper={content.paper}
            onToggleOpen={() => setOpen((v) => !v)}
            onFirstFrame={() => {
              setCardReady(true);
              hideChristmasLoading();
              // The opening gesture already attempted to start music; this is a safe fallback.
              if (!brokeHere) music.start();
            }}
          />
          {content.audioUrl && (
            <button
              type="button"
              aria-label={music.playing ? "关闭音乐" : "播放音乐"}
              aria-pressed={music.playing}
              onClick={music.toggle}
              data-track="toggle_letter_music"
              className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/85 text-stone-700 shadow-sm ring-1 ring-stone-200/70 backdrop-blur transition hover:bg-white"
            >
              {music.playing ? <Music className="h-[18px] w-[18px]" /> : <VolumeX className="h-[18px] w-[18px] text-stone-400" />}
            </button>
          )}
          <div className="absolute bottom-5 right-4 z-20 rounded-full bg-white/90 px-2 py-1 shadow-sm ring-1 ring-stone-200/70 backdrop-blur">
            <SharePosterButton templateId={content.templateId} recipientName={letter.recipientName} greeting={greeting} />
          </div>
        </>
      )}
      {openingError && !content && (
        <div className="absolute inset-x-5 bottom-16 z-30 mx-auto max-w-sm rounded-xl bg-white/95 px-4 py-3 text-center shadow-lg ring-1 ring-stone-200/70 backdrop-blur">
          <p className="text-xs text-red-700" role="alert">{openingError}</p>
          <button type="button" onClick={() => void openLetter()} disabled={opening} className="mt-2 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
            {opening ? "正在重试…" : "重试打开"}
          </button>
        </div>
      )}
      {opening && !content && <p className="pointer-events-none absolute inset-x-0 top-5 z-30 text-center text-xs text-stone-500">正在验证打开次数…</p>}
      {content?.audioUrl && <audio ref={music.audio} src={content.audioUrl} loop preload="auto" />}
    </main>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  // No 3D scene here to lift the loading veil, so the notice does it.
  useEffect(() => hideChristmasLoading(), []);
  return (
    <main className="flex h-dvh items-center justify-center bg-[#fbfaf9] px-6 text-center">
      <div>
        {title && <h1 className="text-base font-semibold text-stone-900">{title}</h1>}
        <p className="mt-1 text-sm text-stone-500">{body}</p>
      </div>
    </main>
  );
}
