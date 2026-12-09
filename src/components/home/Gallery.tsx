"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, BookOpenCheck, PenLine, Settings } from "lucide-react";
import { ChristmasCard3D } from "@/components/ChristmasCard3D";
import { CARD_ASSETS } from "@/lib/cardAssets";
import { editorHref } from "@/lib/editor/editorLinks";
import { track } from "@/lib/analytics/track";
import { ClickTracker } from "@/lib/analytics/clickClient";
import { loadDraft } from "@/lib/editor/draftStorage";
import { CARD_STYLES, CARD_TONES, filterTemplates, type CardFilter } from "@/lib/cardFilters";
import { hideChristmasLoading } from "@/lib/loadingVeil";
import { playSwipe } from "@/lib/sfx";
import { CARD_TEMPLATES, TEMPLATE_MAP } from "@/lib/templates";
import type { CardTemplateId } from "@/lib/types";

const TEMPLATE_IDS = CARD_TEMPLATES.map((t) => t.id);

/**
 * Home (spec §13.1): browse the ready-made cards first, open them, and only
 * then start making one. No editing here. The cards lie fanned out as a
 * dealt hand: drag or swipe to deal through it; tap the front card's cover
 * to open it (the rest step aside); tap it again to close it back to the
 * focused cover; tap empty space (or Esc) to go back to the hand.
 */
export function Gallery() {
  const [templateId, setTemplateId] = useState<CardTemplateId>(CARD_TEMPLATES[0].id);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(false);
  /** Card filter (colour family + style); "全部" means no filtering. */
  const [filter, setFilter] = useState<CardFilter>({ tone: "全部", style: "全部" });
  /** An unfinished draft, if one is saved on this device. */
  const [draftTemplate, setDraftTemplate] = useState<CardTemplateId | null>(null);
  useEffect(() => {
    setDraftTemplate(loadDraft(window.localStorage)?.templateId ?? null);
  }, []);
  const filtered = useMemo(() => filterTemplates(CARD_TEMPLATES, filter), [filter]);
  const filteredIds = useMemo(() => filtered.map((t) => t.id), [filtered]);
  // A tone + style combination can match nothing: fall back to the full hand
  // and say so, instead of dealing an empty hand to the 3D scene.
  const effectiveIds = filteredIds.length > 0 ? filteredIds : TEMPLATE_IDS;
  const effectiveTemplates = filteredIds.length > 0 ? filtered : CARD_TEMPLATES;
  // The filter can hide the card on screen: fall back to the first match.
  useEffect(() => {
    if (!effectiveIds.includes(templateId)) {
      setTemplateId(effectiveIds[0]);
      setOpen(false);
      setFocus(false);
    }
  }, [effectiveIds, templateId]);
  const tpl = TEMPLATE_MAP[templateId];

  const choose = (id: CardTemplateId) => {
    if (id === templateId) return;
    playSwipe("switch");
    setTemplateId(id);
    setOpen(false);
    setFocus(false);
  };
  // Opening always happens on a focused card (the rest of the hand steps aside).
  const toggleOpen = () => {
    setFocus(true);
    // The hinge sounds are cued by the 3D card itself, on the frame it moves.
    if (!open) track("card_open", { template: templateId });
    setOpen((v) => !v);
  };
  // Stable for the card's lifetime (it reads the hand once at mount), so it
  // must not close over `templateId`: set state directly. Rebuilt when the
  // filter changes what the hand holds.
  const hand = useMemo(
    () => ({
      templateIds: effectiveIds,
      onIndex: (i: number) => {
        setTemplateId(effectiveIds[i]);
        setOpen(false);
        setFocus(false);
        playSwipe("switch");
      },
      onFocus: (f: boolean) => {
        setFocus(f);
        if (!f) setOpen(false);
      },
    }),
    [effectiveIds],
  );

  const filterActive = filter.tone !== "全部" || filter.style !== "全部";

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#fbfaf9] select-none">
      <ClickTracker />
      <header className="pointer-events-none absolute left-5 top-4 z-10">
        <h1 className="flex items-center gap-2">
          {/* Brand mark: the little christmas-house gift box, cut out on transparent. */}
          <img src="/assets/brand/mark.webp" alt="" className="h-10 w-auto" />
          {/* Cursive lettering with holly and snowflake accents. */}
          <img src="/assets/brand/logo.webp" alt="Christmas Cards" className="h-8 w-auto" />
        </h1>
      </header>
      <div className="absolute right-4 top-4 z-10 flex items-center gap-2">
        {draftTemplate && (
          <Link
            href={editorHref(draftTemplate)}
            data-track="resume_draft"
            className="flex h-10 items-center rounded-full bg-white/90 px-3.5 text-xs font-medium text-stone-700 shadow-sm ring-1 ring-stone-200/70 backdrop-blur hover:bg-white"
          >
            继续写草稿
          </Link>
        )}
        <Link
          href="/settings"
          aria-label="设置"
          title="设置"
          data-track="open_settings"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-stone-700 shadow-sm ring-1 ring-stone-200/70 backdrop-blur hover:bg-white"
        >
          <Settings className="h-5 w-5" />
        </Link>
      </div>

      {/* Keyed by the hand: the 3D scene reads `hand` once at mount, so a new
          filter deals a fresh hand instead of leaving the old cards fanned out. */}
      <ChristmasCard3D
        key={effectiveIds.join(",")}
        templateId={templateId}
        message={tpl.defaultMessage}
        signature=""
        isOpen={open}
        isPaused={false}
        flyIn={false}
        hand={hand}
        handFocus={focus}
        onToggleOpen={toggleOpen}
        onFirstFrame={hideChristmasLoading}
      />

      {/* Tap hint: the cover itself is the open button, and the first tap
          opens it. Without this line the fan reads as a picture gallery. */}
      <p className="pointer-events-none absolute inset-x-0 bottom-[8.75rem] z-20 flex justify-center px-3">
        <span className="rounded-full bg-stone-900/70 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur">
          {open ? "点一下贺卡就能合上" : "点一下贺卡封面就能打开"}
        </span>
      </p>

      {/* Card filter: colour family + style, above the bottom bar. */}
      <div className="absolute inset-x-0 bottom-[5.5rem] z-20 flex justify-center px-3">
        <div className="flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full bg-white/90 px-2 py-1.5 shadow-sm ring-1 ring-stone-200/70 backdrop-blur" role="group" aria-label="筛选贺卡">
          <FilterChip label="全部" active={!filterActive} onClick={() => setFilter({ tone: "全部", style: "全部" })} />
          {CARD_TONES.map((tone) => (
            <FilterChip key={tone} label={tone} active={filter.tone === tone} onClick={() => setFilter((f) => ({ ...f, tone: f.tone === tone ? "全部" : tone }))} />
          ))}
          <span className="h-4 w-px shrink-0 bg-stone-200" />
          {CARD_STYLES.map((style) => (
            <FilterChip key={style} label={style} active={filter.style === style} onClick={() => setFilter((f) => ({ ...f, style: f.style === style ? "全部" : style }))} />
          ))}
        </div>
      </div>
      {filteredIds.length === 0 && (
        <p className="absolute inset-x-0 bottom-[11.25rem] z-20 text-center text-xs text-stone-500">这个组合没有卡片，正在显示全部卡片。</p>
      )}

      <nav
        aria-label="挑选贺卡"
        className="absolute inset-x-0 bottom-5 z-20 mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] items-center gap-1.5 rounded-2xl border border-stone-200/80 bg-white/90 px-2.5 py-2 shadow-[0_10px_40px_rgba(0,0,0,0.08)] backdrop-blur-xl"
      >
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
          {effectiveTemplates.map((t) => (
            <button
              key={t.id}
              type="button"
              title={t.name}
              aria-label={`看看「${t.name}」`}
              aria-pressed={templateId === t.id}
              onClick={() => choose(t.id)}
              data-track="pick_card"
              data-track-target={t.id}
              className={`relative shrink-0 rounded-lg p-1 transition ${templateId === t.id ? "bg-stone-100" : "opacity-70 hover:opacity-100"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={CARD_ASSETS[t.id].coverSrc} alt="" className="h-9 w-[26px] rounded-[4px] object-cover shadow-sm sm:h-11 sm:w-8" />
              {templateId === t.id && <span className="absolute -bottom-0.5 left-1/2 h-0.5 w-5 -translate-x-1/2 rounded-full bg-stone-900" />}
            </button>
          ))}
        </div>
        <span className="mx-1 h-7 w-px shrink-0 bg-stone-200" />
        <button
          type="button"
          aria-label={open ? "合上贺卡" : "翻开贺卡"}
          title={open ? "合上" : "翻开"}
          onClick={toggleOpen}
          data-track={open ? "close_card" : "open_card"}
          className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-medium text-stone-700 hover:bg-stone-100"
        >
          {open ? <BookOpenCheck className="h-5 w-5" /> : <BookOpen className="h-5 w-5" />}
          <span className="whitespace-nowrap">{open ? "合上" : "翻开"}</span>
        </button>
        {/* Spec §13.1: start making the card that is on screen right now. */}
        <Link
          href={editorHref(templateId)}
          onClick={() => track("card_make", { template: templateId })}
          data-track="make_card"
          data-track-target={templateId}
          className="ml-0.5 flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 text-sm font-medium text-white transition hover:bg-stone-800"
        >
          <PenLine className="h-4 w-4" />
          <span className="whitespace-nowrap">制作贺卡</span>
        </Link>
      </nav>
    </main>
  );
}

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      data-track="filter_cards"
      data-track-target={label}
      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${active ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`}
    >
      {label}
    </button>
  );
}
