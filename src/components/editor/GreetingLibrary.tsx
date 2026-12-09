"use client";

import { useState } from "react";
import { GREETING_GROUPS } from "@/lib/greetings";

/**
 * 祝福语库面板（编辑器底部入口）：12 条祝福，分圣诞 / 新年 / 友情 / 家人
 * 四组，点一下写进正文。The three built-ins in ContextPanel are untouched
 * (that file belongs to the fonts/cards line); this is the grouped library.
 */
export function GreetingLibrary({ onPick, onClose }: { onPick: (text: string) => void; onClose: () => void }) {
  const [group, setGroup] = useState(GREETING_GROUPS[0].id);
  const current = GREETING_GROUPS.find((g) => g.id === group) ?? GREETING_GROUPS[0];
  return (
    <div role="dialog" aria-label="祝福语库" className="absolute inset-x-0 bottom-0 z-30 mx-auto w-full max-w-lg rounded-t-2xl border border-stone-200/70 bg-white p-4 shadow-xl">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-stone-900">祝福语库 · 点一下写进正文</h2>
        <button type="button" onClick={onClose} aria-label="关闭" className="rounded-lg px-2 py-1 text-lg leading-none text-stone-400 hover:bg-stone-100">×</button>
      </div>
      <div className="mb-3 flex gap-1.5" role="group" aria-label="分组">
        {GREETING_GROUPS.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setGroup(g.id)}
            aria-pressed={group === g.id}
            className={`rounded-full px-3 py-1.5 text-xs font-medium ${group === g.id ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}
          >
            {g.label}
          </button>
        ))}
      </div>
      <ul className="space-y-1.5">
        {current.items.map((text) => (
          <li key={text}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(text)}
              data-track="pick_greeting"
              data-track-target={current.label}
              className="block w-full rounded-lg bg-stone-50 px-3 py-2 text-left text-xs leading-relaxed whitespace-pre-line text-stone-700 hover:bg-stone-100"
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
