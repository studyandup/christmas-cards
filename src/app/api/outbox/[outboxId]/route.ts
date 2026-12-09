import { letterStatus } from "@/lib/letter/delivery";
import { getLetterRepository } from "@/lib/server/letterStore";
import { fail, ok, OUTBOX_ID_PATTERN, toErrorResponse } from "@/lib/server/http";
import type { OutboxEntry } from "@/lib/letter/model";
import type { CardTemplateId } from "@/lib/types";

type Context = { params: Promise<{ outboxId: string }> };

/** Outbox row plus the last-opened stamp and what the share poster needs. */
export interface OutboxEntryWithStats extends OutboxEntry {
  lastOpenedAt: string | null;
  templateId: CardTemplateId;
  greeting: string | null;
}

/** The sender's private list of letters and where each one is. */
export async function GET(_request: Request, { params }: Context): Promise<Response> {
  try {
    const { outboxId } = await params;
    if (!OUTBOX_ID_PATTERN.test(outboxId)) return fail("无效的寄件箱", 400);
    const now = new Date();
    const letters = await (await getLetterRepository()).listByOutbox(outboxId);
    const entries: OutboxEntryWithStats[] = letters.map((l) => {
      const bodyText = l.elements.find((e) => e.kind === "text" && e.slot === "body");
      const anyText = l.elements.find((e) => e.kind === "text");
      return {
        id: l.id,
        recipientName: l.recipientName,
        createdAt: l.createdAt,
        deliverAt: l.deliverAt,
        openedAt: l.openedAt,
        openCount: l.openCount,
        maxOpens: l.maxOpens,
        expiresAt: l.expiresAt,
        status: letterStatus(l, now),
        lastOpenedAt: l.lastOpenedAt,
        templateId: l.templateId,
        greeting: (bodyText?.kind === "text" ? bodyText.text : null) ?? (anyText?.kind === "text" ? anyText.text : null) ?? null,
      };
    });
    const response = ok({ letters: entries });
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  } catch (error) {
    return toErrorResponse(error, "GET /api/outbox/:outboxId");
  }
}
