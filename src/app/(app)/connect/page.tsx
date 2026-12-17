import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireInternal } from "@/server/session";
import { copilotEnabled } from "@/server/copilot";
import { startConnect } from "@/server/actions/connect";
import { PageHeader, EmptyState } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Field, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { AgentMark } from "@/components/ui/agent-mark";
import { DateText } from "@/components/domain/date";
import { RUN_STATUS } from "./status";

export const metadata = { title: "Connect" };

/**
 * The control room. Hand Amana a need in plain words; it looks through the network, asks the best
 * few people privately, and drafts a shortlist from those who say yes. Nobody is introduced until
 * you approve.
 */
export default async function ConnectPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireInternal();
  const sp = await searchParams;
  const [runs, accounts] = await Promise.all([
    prisma.agentRun.findMany({ where: { tenantId: user.tenantId }, orderBy: { createdAt: "desc" }, take: 30, include: { asks: { select: { status: true, approvedAt: true } } } }),
    prisma.commercialAccount.findMany({ where: { tenantId: user.tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const waiting = runs.filter((r) => r.status === "SHORTLIST").length;
  const ai = copilotEnabled();

  return (
    <>
      <PageHeader title="Connect" description="Tell Amana who you need. It finds the people the network knows best, asks them privately whether they would like to be put forward, and brings you a shortlist of those who said yes. Nobody is introduced until you approve." />

      <section className="widget p-5 sm:p-6" aria-labelledby="ask-amana">
        <div className="flex items-center gap-3">
          <AgentMark size={28} />
          <h2 id="ask-amana" className="text-[17px] font-semibold text-ink">Who do you need?</h2>
        </div>
        {sp.error === "short" ? <p role="alert" className="mt-3 text-[13px] text-risk">Say a little more: the role, where, and for how long.</p> : null}
        <form action={startConnect} className="mt-4 space-y-3">
          <Textarea name="need" required minLength={10} maxLength={2000} rows={3} placeholder="An interim CFO for an energy company in Dubai, six months, starting March" aria-label="The need, in plain words" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <Field label="For" className="sm:w-[320px]">
              <Select name="accountId" defaultValue="">
                <option value="">No client yet</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </Field>
            <SubmitButton pendingText="Starting…">Ask Amana to find someone</SubmitButton>
          </div>
          <p className="text-[12.5px] text-ink-faint">{ai ? "Amana works with the AI model on your network's records." : "Running on the built-in matcher. Add an Anthropic key to let Amana reason over the records itself."}</p>
        </form>
      </section>

      <section className="mt-8" aria-labelledby="runs">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="runs" className="text-[17px] font-semibold text-ink">What Amana is working on</h2>
          {waiting ? <span className="text-[13px] font-medium text-ink-muted">{waiting} waiting for your approval</span> : null}
        </div>
        {runs.length === 0 ? <EmptyState title="Nothing yet" description="Describe a need above and Amana will start looking." /> : (
          <ul className="divide-y divide-line rounded-[18px] border border-line bg-surface" data-runs>
            {runs.map((r) => {
              const s = RUN_STATUS[r.status];
              const yes = r.asks.filter((a) => a.status === "YES").length;
              return (
                <li key={r.id}>
                  <Link href={`/connect/${r.id}`} className="group flex items-center gap-4 px-4 py-3.5 hover:bg-surface-hover sm:px-5" data-run={r.status}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-semibold text-ink">{r.title ?? r.need}</span>
                      <span className="mt-0.5 block text-[12.5px] text-ink-faint">{r.asks.length ? `${r.asks.length} asked · ${yes} said yes` : "Looking"} · <DateText date={r.createdAt} relative /></span>
                    </span>
                    <Badge tone={s.tone}>{s.label}</Badge>
                    <ArrowRight className="h-4 w-4 flex-none text-ink-faint group-hover:text-ink" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
