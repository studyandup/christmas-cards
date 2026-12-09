"use client";

import type { DeliveryChoice, ExpiryDays, MaxOpenCount } from "@/lib/letter/model";
import { DeliveryDatePicker } from "./DeliveryDatePicker";

const OPTIONS: { kind: DeliveryChoice["kind"]; label: string }[] = [
  { kind: "now", label: "立刻送达" },
  { kind: "christmas-eve", label: "平安夜 12/24" },
  { kind: "christmas", label: "圣诞节 12/25" },
  { kind: "date", label: "自选日期" },
];

const OPEN_OPTIONS: { value: MaxOpenCount; label: string }[] = [
  { value: null, label: "不限" },
  { value: 1, label: "1 次" },
  { value: 3, label: "3 次" },
  { value: 5, label: "5 次" },
  { value: 10, label: "10 次" },
];

const EXPIRY_OPTIONS: { value: ExpiryDays; label: string }[] = [
  { value: null, label: "不过期" },
  { value: 1, label: "1 天" },
  { value: 7, label: "7 天" },
  { value: 30, label: "30 天" },
  { value: 90, label: "90 天" },
];

interface Props {
  recipientName: string;
  delivery: DeliveryChoice;
  maxOpens: MaxOpenCount;
  expiresInDays: ExpiryDays;
  sending: boolean;
  error: string | null;
  onDelivery(choice: DeliveryChoice): void;
  onMaxOpens(value: MaxOpenCount): void;
  onExpiresInDays(value: ExpiryDays): void;
  onSend(): void;
}

function ChoiceRow<T extends string | number | null>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange(value: T): void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`rounded-lg px-2.5 py-1.5 text-xs transition ${value === option.value ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Confirm delivery and recipient access rules before sending. */
export function SendPanel({
  recipientName,
  delivery,
  maxOpens,
  expiresInDays,
  sending,
  error,
  onDelivery,
  onMaxOpens,
  onExpiresInDays,
  onSend,
}: Props) {
  const today = new Date().toLocaleDateString("en-CA");
  return (
    <div className="mx-auto flex max-h-[60dvh] w-full max-w-sm flex-col gap-4 overflow-y-auto p-6 lg:max-h-full">
      <div>
        <h2 className="text-base font-semibold text-stone-900">寄给 {recipientName || "…"}</h2>
        <p className="mt-1 text-xs text-stone-500">信封已经封好。选好什么时候送到，以及收件人可以查看多久、多少次。</p>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-stone-600">什么时候送到</legend>
        <div className="flex flex-wrap gap-1.5">
          {OPTIONS.map((d) => (
            <button
              key={d.kind}
              type="button"
              aria-pressed={delivery.kind === d.kind}
              onClick={() => onDelivery(d.kind === "date" ? { kind: "date", date: today } : ({ kind: d.kind } as DeliveryChoice))}
              className={`rounded-lg px-2.5 py-1.5 text-xs transition ${delivery.kind === d.kind ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
            >
              {d.label}
            </button>
          ))}
        </div>
        {delivery.kind === "date" && (
          <DeliveryDatePicker value={delivery.date} min={today} onChange={(date) => onDelivery({ kind: "date", date })} />
        )}
        <p className="mt-1.5 text-[11px] text-stone-400">按你所在时区的送达日期计算；送达前，朋友只能看到一封在路上的信。</p>
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-stone-600">最多可以打开几次</legend>
        <ChoiceRow options={OPEN_OPTIONS} value={maxOpens} onChange={onMaxOpens} />
        <p className="mt-1.5 text-[11px] text-stone-400">每次成功拆封并显示正文，才会扣减一次。</p>
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-stone-600">信件有效期</legend>
        <ChoiceRow options={EXPIRY_OPTIONS} value={expiresInDays} onChange={onExpiresInDays} />
        <p className="mt-1.5 text-[11px] text-stone-400">从送达时开始计算；到期后，原链接将无法再次打开。</p>
      </fieldset>

      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600" role="alert">{error}</p>}
      <button
        type="button"
        onClick={onSend}
        disabled={sending || recipientName.trim() === ""}
        data-track="send_letter"
        className="rounded-xl bg-stone-900 py-2.5 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-50"
      >
        {sending ? "寄出中…" : "寄出"}
      </button>
    </div>
  );
}
