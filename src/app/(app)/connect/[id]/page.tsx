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
import { ASK_STATUS } from "../status";
import { RunStages } from "../parts";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireInternal();
  const run = await prisma.agentRun.findFirst({ where: { id: (await params).id, tenantId: user.tenantId }, select: { title: true } });
  return { title: run?.title ?? "Introductions" };
}

const ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  received: Inbox, search: Search, read: BookOpen, ask: Send, answer: MessageCircle, shortlist: ListChecks, introduce: Handshake, note: Info, error: AlertTriangle,
};

const initials = (p: { firstName: string; lastName: string }) => `${p.firstName[0] ?? ""}${p.lastName[0] ?? ""}`.toUpperCase();

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireInternal();
  const { id } = await params;
  const run = await prisma.agentRun.findFirst({
    where: { id, tenantId: user.tenantId },
    include: {
      steps: { orderBy: { createdAt: "desc" } },
      asks: { orderBy: { createdAt: "asc" }, include: { person: { select: { id: true, firstName: true, lastName: true, preferredName: true, headline: true, currentRole: true, primaryCity: true } } } },
    },
  });
  if (!run) notFound();
  const account = run.accountId ? await prisma.commercialAccount.findFirst({ where: { id: run.accountId, tenantId: user.tenantId }, select: { name: true } }) : null;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
  const live = run.status === "WORKING" || run.status === "ASKING";
  const yes = run.asks.filter((a) => a.status === "YES");
  const pending = run.asks.filter((a) => a.status === "PENDING" || a.status === "MORE").length;
  const toApprove = yes.filter((a) => !a.approvedAt);
  const introduced = run.asks.filter((a) => a.approvedAt).length;
  const nameOf = (p: { preferredName: string | null; firstName: string; lastName: string }) => p.preferredName || fullName(p);

  const now: Record<string, string> = {
    WORKING: "Amana is searching your network and reading the records of the likeliest people.",
    ASKING: `Waiting for ${pending} ${pending === 1 ? "answer" : "answers"}.${yes.length ? ` ${yes.length} said yes so far.` : ""} Send each person their private link below.`,
    SHORTLIST: `${toApprove.length} ${toApprove.length === 1 ? "person has" : "people have"} said yes. Choose who to introduce.`,
    INTRODUCED: `Done. ${introduced} introduced; they${run.accountId ? " and the client" : ""} have been told.`,
    CLOSED: run.asks.length ? "Closed." : "Closed. Nobody in your network fits this yet. Invite someone who does, or ask a member who they know.",
    FAILED: "Stopped because something went wrong. Start the request again.",
  };

  return (
    <>
      <RunLive active={live} />
      <PageHeader title={run.title ?? "A request"} description={<>{run.need.trim() !== (run.title ?? "") ? <>“{run.need}”</> : null}{account ? <>{run.need.trim() !== (run.title ?? "") ? " · " : ""}For <span className="font-semibold text-ink">{account.name}</span></> : null}</>}>
        <div data-run-status={run.status}>
          <RunStages status={run.status} reached={run.asks.length ? 2 : 1} />
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[15px] font-medium text-ink" data-now>{now[run.status]}</p>
            <div className="flex flex-wrap gap-2">
              {run.status === "ASKING" && yes.length ? <form action={draftNow}><input type="hidden" name="runId" value={run.id} /><SubmitButton variant="secondary" size="sm" pendingText="Drafting…">Draft the shortlist now</SubmitButton></form> : null}
              {live || run.status === "SHORTLIST" ? <form action={closeRun}><input type="hidden" name="runId" value={run.id} /><SubmitButton variant="ghost" size="sm" pendingText="Closing…">Close request</SubmitButton></form> : null}
            </div>
          </div>
        </div>
      </PageHeader>

      {run.status === "SHORTLIST" && toApprove.length ? (
        <section className="approve-box mb-6" aria-labelledby="approve" data-approve>
          <h2 id="approve" className="text-[18px] font-semibold text-ink">Who should be introduced?</h2>
          <p className="mt-1 text-[13.5px] text-ink-muted">Each person below has said yes. The client sees only the line in quotes until they choose to meet.</p>
          <form action={approveShortlist} className="mt-4">
            <input type="hidden" name="runId" value={run.id} />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {toApprove.map((a) => (
                <label key={a.id} className="approve-pick">
                  <input type="checkbox" name="askId" value={a.id} defaultChecked className="mt-1 h-4 w-4 flex-none accent-[#24348f]" />
                  <span className="min-w-0">
                    <span className="block text-[14.5px] font-semibold text-ink">{nameOf(a.person)}</span>
                    <span className="mt-1 block text-[13.5px] leading-[1.5] text-ink-muted">“{a.pitch}”</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="mt-4"><SubmitButton pendingText="Introducing…">Approve and introduce</SubmitButton></div>
          </form>
        </section>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="people">
          <h2 id="people" className="mb-3 text-[18px] font-semibold text-ink">People Amana asked</h2>
          {run.asks.length === 0 ? (
            <p className="rounded-[18px] border border-dashed border-line-strong px-5 py-6 text-[14px] text-ink-muted">{run.status === "WORKING" ? "Amana is still looking. The people it asks appear here." : "Nobody was asked."}</p>
          ) : (
            <ul className="space-y-3" data-asks>
              {run.asks.map((a) => {
                const as = ASK_STATUS[a.status];
                return (
                  <li key={a.id} className="person-ask" data-ask={a.status}>
                    <div className="flex items-start gap-3">
                      <span className="person-ask-avatar" aria-hidden="true">{initials(a.person)}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                          <div className="min-w-0">
                            <Link href={`/network/${a.person.id}`} className="text-[15px] font-semibold text-ink hover:underline">{nameOf(a.person)}</Link>
                            <p className="text-[13px] text-ink-muted">{[a.person.headline || a.person.currentRole, a.person.primaryCity].filter(Boolean).join(" · ")}</p>
                          </div>
                          <Badge tone={a.approvedAt ? "teal" : as.tone}>{a.approvedAt ? "Introduced" : as.label}</Badge>
                        </div>
                        {a.why ? <p className="mt-2 text-[13.5px] leading-[1.5] text-ink"><span className="font-semibold">Why Amana chose them: </span>{a.why}</p> : null}
                        {a.reply ? <p className="mt-2 text-[13.5px] text-ink"><span className="font-semibold">Their reply: </span>{a.reply}</p> : null}
                        <details className="mt-2 group">
                          <summary className="cursor-pointer text-[13px] font-medium text-[#24348f]">What Amana asked them</summary>
                          <p className="mt-2 rounded-[12px] bg-surface-muted px-3 py-2 text-[13px] leading-[1.55] text-ink-muted">{a.message}</p>
                        </details>
                        {a.status === "PENDING" || a.status === "MORE" ? (
                          <div className="mt-3">
                            <p className="mb-1.5 text-[12.5px] text-ink-faint">Send {a.person.firstName} this private link by email or message. It needs no sign-in.</p>
                            <CopyLink url={`${origin}/a/${signAskLink(a.id)}`} label={`Answer link for ${nameOf(a.person)}`} />
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="widget p-5" aria-labelledby="log">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="log" className="text-[16px] font-semibold text-ink">What Amana did</h2>
            <span className="text-[12px] text-ink-faint">{run.mode === "ai" ? "AI model" : "Built-in matcher"}</span>
          </div>
          {run.summary ? <p className="mt-2 text-[13px] leading-[1.5] text-ink-muted">{run.summary}</p> : null}
          <ol className="log mt-4" data-steps aria-live="polite">
            {run.status === "WORKING" ? <li className="log-step" data-working><span className="log-dot is-now" aria-hidden="true" /><p className="text-[13px] font-medium text-ink">Working…</p></li> : null}
            {run.steps.map((st) => {
              const Icon = ICON[st.kind] ?? Info;
              return (
                <li key={st.id} className="log-step" data-step={st.kind}>
                  <span className="log-dot" aria-hidden="true"><Icon className="h-3 w-3" /></span>
                  <div className="min-w-0">
                    <p className="text-[13px] leading-[1.5] text-ink">{st.text}</p>
                    <p className="text-[11.5px] text-ink-faint"><DateText date={st.createdAt} relative /></p>
                  </div>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>
    </>
  );
}
