import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireInternal } from "@/server/session";
import { copilotEnabled } from "@/server/copilot";
import { startConnect } from "@/server/actions/connect";
import { PageHeader } from "@/components/ui/page";
import { DateText } from "@/components/domain/date";
import { ConnectComposer } from "@/components/domain/connect-composer";
import { HowItWorks, RunStages } from "./parts";

export const metadata = { title: "Introductions" };

/** One plain sentence on where a request stands. */
function whereItStands(r: { status: string; asks: { status: string; approvedAt: Date | null }[] }) {
  const asked = r.asks.length, answered = r.asks.filter((a) => a.status !== "PENDING").length, yes = r.asks.filter((a) => a.status === "YES").length;
  switch (r.status) {
    case "WORKING": return "Amana is looking through your network";
    case "ASKING": return `${answered} of ${asked} answered${yes ? ` · ${yes} said yes` : ""}`;
    case "SHORTLIST": return `${yes} ${yes === 1 ? "person" : "people"} said yes · waiting for your approval`;
    case "INTRODUCED": return `${r.asks.filter((a) => a.approvedAt).length} introduced`;
    case "FAILED": return "Stopped. Start it again";
    default: return asked ? "Closed" : "Closed · nobody fitted yet";
  }
}

/**
 * Introductions: tell Amana who you need; it finds the right people in your network, asks them
 * privately, and brings you the ones who say yes. Nobody is introduced until you approve.
 */
export default async function ConnectPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireInternal();
  const sp = await searchParams;
  const [runs, accounts] = await Promise.all([
    prisma.agentRun.findMany({ where: { tenantId: user.tenantId }, orderBy: { createdAt: "desc" }, take: 30, include: { asks: { select: { status: true, approvedAt: true } } } }),
    prisma.commercialAccount.findMany({ where: { tenantId: user.tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const order = (s: string) => (s === "SHORTLIST" ? 0 : s === "ASKING" || s === "WORKING" ? 1 : 2);
  const sorted = [...runs].sort((a, b) => order(a.status) - order(b.status));
  const waiting = runs.filter((r) => r.status === "SHORTLIST").length;

  return (
    <>
      <PageHeader title="Introductions" description="Tell Amana who you need. It finds the right people in your network, asks them privately, and brings you the ones who say yes.">
        <HowItWorks />
      </PageHeader>

      <ConnectComposer action={startConnect} accounts={accounts} error={sp.error === "short" ? "Say a little more: the role, where, and for how long." : null} />
      <p className="mt-2 px-1 text-[12.5px] text-ink-faint">{copilotEnabled() ? "Amana is using the AI model to read your network's records." : "Amana is using the built-in matcher. Connect the AI model to let it read each record and write each message itself."}</p>

      <section className="mt-9" aria-labelledby="requests">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="requests" className="text-[18px] font-semibold text-ink">Your requests</h2>
          {waiting ? <span className="text-[13px] font-semibold text-[#24348f]">{waiting} waiting for your approval</span> : null}
        </div>
        {sorted.length === 0 ? (
          <p className="rounded-[18px] border border-dashed border-line-strong px-5 py-6 text-[14px] text-ink-muted">Nothing yet. Describe who you need above, or tap an example, and Amana starts at once. You can watch each step as it happens.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2" data-runs>
            {sorted.map((r) => (
              <li key={r.id}>
                <Link href={`/connect/${r.id}`} className={`run-card group ${r.status === "SHORTLIST" ? "is-attention" : ""}`} data-run={r.status}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold text-ink">{r.title ?? r.need}</p>
                      <p className="mt-0.5 truncate text-[12.5px] text-ink-faint">{r.accountId && names.get(r.accountId) ? `For ${names.get(r.accountId)} · ` : ""}<DateText date={r.createdAt} relative /></p>
                    </div>
                    <ArrowRight className="mt-1 h-4 w-4 flex-none text-ink-faint transition-colors group-hover:text-ink" aria-hidden="true" />
                  </div>
                  <div className="mt-3"><RunStages status={r.status} size="sm" reached={r.asks.length ? 2 : 1} /></div>
                  <p className={`mt-2 text-[13px] ${r.status === "SHORTLIST" ? "font-semibold text-[#24348f]" : "text-ink-muted"}`}>{whereItStands(r)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
