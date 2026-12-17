import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { Search, BookOpen, Send, MessageCircle, ListChecks, Handshake, Info, AlertTriangle, Inbox } from "lucide-react";
import { prisma } from "@/lib/db";
import { fullName } from "@/lib/utils";
import { signAskLink } from "@/lib/ask-link";
import { requireInternal } from "@/server/session";
import { approveShortlist, draftNow, closeRun } from "@/server/actions/connect";
import { PageHeader } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { DateText } from "@/components/domain/date";
import { RunLive, CopyLink } from "@/components/domain/connect-live";
import { RUN_STATUS, ASK_STATUS } from "../status";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireInternal();
  const run = await prisma.agentRun.findFirst({ where: { id: (await params).id, tenantId: user.tenantId }, select: { title: true } });
  return { title: run?.title ?? "Connect" };
}

const ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  received: Inbox, search: Search, read: BookOpen, ask: Send, answer: MessageCircle, shortlist: ListChecks, introduce: Handshake, note: Info, error: AlertTriangle,
};

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireInternal();
  const { id } = await params;
  const run = await prisma.agentRun.findFirst({
    where: { id, tenantId: user.tenantId },
    include: {
      steps: { orderBy: { createdAt: "asc" } },
      asks: { orderBy: { createdAt: "asc" }, include: { person: { select: { id: true, firstName: true, lastName: true, preferredName: true, headline: true } } } },
    },
  });
  if (!run) notFound();
  const account = run.accountId ? await prisma.commercialAccount.findFirst({ where: { id: run.accountId, tenantId: user.tenantId }, select: { name: true } }) : null;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
  const s = RUN_STATUS[run.status];
  const live = run.status === "WORKING" || run.status === "ASKING";
  const yes = run.asks.filter((a) => a.status === "YES");
  const toApprove = yes.filter((a) => !a.approvedAt);
  const nameOf = (p: { preferredName: string | null; firstName: string; lastName: string }) => p.preferredName || fullName(p);

  return (
    <>
      <RunLive active={live} />
      <PageHeader
        title={run.title ?? "A need"}
        description={<>“{run.need}”{account ? <> · for {account.name}</> : null}</>}
        actions={<Badge tone={s.tone} data-run-status={run.status}>{s.label}</Badge>}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section className="widget p-5 sm:p-6" aria-labelledby="timeline">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="timeline" className="text-[17px] font-semibold text-ink">What Amana did</h2>
            <span className="text-[12.5px] text-ink-faint">{run.mode === "ai" ? "With the AI model" : "With the built-in matcher"}</span>
          </div>
          <ol className="mt-4 space-y-3" data-steps aria-live="polite">
            {run.steps.map((st) => {
              const Icon = ICON[st.kind] ?? Info;
              return (
                <li key={st.id} className="flex gap-3" data-step={st.kind}>
                  <span className="tile !h-8 !w-8 !rounded-[9px] mt-0.5"><Icon className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] leading-[1.5] text-ink">{st.text}</p>
                    <p className="mt-0.5 text-[12px] text-ink-faint"><DateText date={st.createdAt} relative /></p>
                  </div>
                </li>
              );
            })}
            {run.status === "WORKING" ? <li className="flex gap-3 text-[13.5px] text-ink-muted" data-working><span className="tile !h-8 !w-8 !rounded-[9px]"><Search className="h-3.5 w-3.5" aria-hidden="true" /></span><span className="pt-1.5">Amana is working…</span></li> : null}
          </ol>
          {run.summary ? <p className="mt-5 border-t border-line pt-4 text-[13.5px] leading-[1.55] text-ink-muted"><span className="font-semibold text-ink">Amana’s note: </span>{run.summary}</p> : null}
        </section>

        <div className="space-y-5">
          {run.status === "SHORTLIST" && toApprove.length ? (
            <section className="widget p-5" aria-labelledby="approve" data-approve>
              <h2 id="approve" className="text-[17px] font-semibold text-ink">Approve the introductions</h2>
              <p className="mt-1 text-[13px] text-ink-muted">Each of these people has said yes. The client sees the anonymised line, not the name, until they choose to meet.</p>
              <form action={approveShortlist} className="mt-4 space-y-3">
                <input type="hidden" name="runId" value={run.id} />
                {toApprove.map((a) => (
                  <label key={a.id} className="flex gap-3 rounded-[14px] border border-line p-3">
                    <input type="checkbox" name="askId" value={a.id} defaultChecked className="mt-1 h-4 w-4 flex-none accent-[#24348f]" />
                    <span className="min-w-0">
                      <span className="block text-[14px] font-semibold text-ink">{nameOf(a.person)}</span>
                      <span className="mt-0.5 block text-[13px] leading-[1.5] text-ink-muted">The client sees: “{a.pitch}”</span>
                    </span>
                  </label>
                ))}
                <SubmitButton pendingText="Introducing…">Approve and introduce</SubmitButton>
              </form>
            </section>
          ) : null}

          <section className="widget p-5" aria-labelledby="asked">
            <h2 id="asked" className="text-[17px] font-semibold text-ink">Who Amana asked</h2>
            {run.asks.length === 0 ? <p className="mt-2 text-[13.5px] text-ink-muted">{run.status === "WORKING" ? "Nobody yet. Amana is still looking." : "Nobody: no one in the network fits yet."}</p> : (
              <ul className="mt-3 space-y-4" data-asks>
                {run.asks.map((a) => {
                  const as = ASK_STATUS[a.status];
                  return (
                    <li key={a.id} className="border-t border-line pt-4 first:border-0 first:pt-0" data-ask={a.status}>
                      <div className="flex items-start justify-between gap-3">
                        <Link href={`/network/${a.person.id}`} className="min-w-0 text-[14px] font-semibold text-ink hover:underline">{nameOf(a.person)}</Link>
                        <Badge tone={a.approvedAt ? "teal" : as.tone}>{a.approvedAt ? "Introduced" : as.label}</Badge>
                      </div>
                      {a.why ? <p className="mt-1 text-[12.5px] leading-[1.5] text-ink-faint">Why: {a.why}</p> : null}
                      <p className="mt-2 rounded-[12px] bg-surface-muted px-3 py-2 text-[13px] leading-[1.5] text-ink-muted">{a.message}</p>
                      {a.reply ? <p className="mt-2 text-[13px] text-ink"><span className="font-semibold">Their reply: </span>{a.reply}</p> : null}
                      {a.status === "PENDING" || a.status === "MORE" ? (
                        <div className="mt-2.5">
                          <p className="mb-1.5 text-[12px] text-ink-faint">Their private answer link. Send it however suits them; it needs no sign-in.</p>
                          <CopyLink url={`${origin}/a/${signAskLink(a.id)}`} label={`Answer link for ${nameOf(a.person)}`} />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {live || run.status === "SHORTLIST" ? (
            <div className="flex flex-wrap gap-2">
              {run.status === "ASKING" && yes.length ? (
                <form action={draftNow}><input type="hidden" name="runId" value={run.id} /><SubmitButton variant="secondary" pendingText="Drafting…">Draft the shortlist now</SubmitButton></form>
              ) : null}
              <form action={closeRun}><input type="hidden" name="runId" value={run.id} /><SubmitButton variant="ghost" pendingText="Closing…">Close this</SubmitButton></form>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
