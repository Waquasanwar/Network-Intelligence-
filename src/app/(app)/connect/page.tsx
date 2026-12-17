import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { fullName } from "@/lib/utils";
import { photoSrc } from "@/lib/photo-src";
import { requireInternal } from "@/server/session";
import { copilotEnabled } from "@/server/copilot";
import { startConnect } from "@/server/actions/connect";
import { PageHeader } from "@/components/ui/page";
import { DateText } from "@/components/domain/date";
import { ConnectComposer } from "@/components/domain/connect-composer";
import { Face } from "@/components/domain/intro-map";

export const metadata = { title: "Introductions" };

/** Where a request stands, in two or three words. */
function standing(status: string, asks: { status: string; approvedAt: Date | null }[]) {
  const pending = asks.filter((a) => a.status === "PENDING" || a.status === "MORE").length, yes = asks.filter((a) => a.status === "YES").length;
  if (status === "WORKING") return "Amana is looking";
  if (status === "ASKING") return yes ? `${yes} said yes · ${pending} to answer` : `Waiting on ${pending}`;
  if (status === "SHORTLIST") return `${yes} said yes`;
  if (status === "INTRODUCED") return `${asks.filter((a) => a.approvedAt).length} introduced`;
  if (status === "FAILED") return "Stopped";
  return asks.length ? "Closed" : "Nobody fitted";
}

/**
 * Introductions. You say who you need; Amana finds the people your network knows, asks them
 * privately, and comes back with the ones who said yes. The only thing it needs from you is the
 * need, and then your decision.
 */
export default async function ConnectPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireInternal();
  const sp = await searchParams;
  const [runs, accounts] = await Promise.all([
    prisma.agentRun.findMany({
      where: { tenantId: user.tenantId }, orderBy: { createdAt: "desc" }, take: 30,
      include: { asks: { orderBy: { createdAt: "asc" }, select: { status: true, approvedAt: true, person: { select: { id: true, firstName: true, lastName: true, preferredName: true, photoUrl: true, privacy: true } } } } },
    }),
    prisma.commercialAccount.findMany({ where: { tenantId: user.tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const yourMove = runs.filter((r) => r.status === "SHORTLIST");
  const active = runs.filter((r) => r.status === "WORKING" || r.status === "ASKING");
  const done = runs.filter((r) => !["SHORTLIST", "WORKING", "ASKING"].includes(r.status));
  const groups = [
    { key: "move", title: "Your move", runs: yourMove },
    { key: "active", title: "Amana is on it", runs: active },
    { key: "done", title: "Done", runs: done },
  ].filter((g) => g.runs.length);

  return (
    <>
      <PageHeader title="Who do you need?" description="Describe the role. Amana finds the people your network knows, asks them privately, and comes back with the ones who said yes.">
        <ConnectComposer action={startConnect} accounts={accounts} error={sp.error === "short" ? "Say a little more: the role, where, and for how long." : null} />
        {!copilotEnabled() ? <p className="mt-2.5 text-[12.5px] text-ink-faint">Running on the built-in matcher until the AI model is connected.</p> : null}
      </PageHeader>

      {groups.map((g) => (
        <section key={g.key} className="mt-7" aria-labelledby={`g-${g.key}`}>
          <h2 id={`g-${g.key}`} className="mb-2.5 text-[15px] font-semibold text-ink">{g.title}</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface" data-runs>
            {g.runs.map((r) => (
              <li key={r.id}>
                <Link href={`/connect/${r.id}`} className={`req-row group ${r.status === "SHORTLIST" ? "is-attention" : ""}`} data-run={r.status}>
                  <span className="faces w-[118px] flex-none">
                    {r.asks.slice(0, 4).map((a) => {
                      const n = a.person.preferredName || fullName(a.person);
                      return <span key={a.person.id} data-state={a.approvedAt ? "INTRODUCED" : a.status} title={n}><Face name={n} photo={photoSrc(a.person)} size={34} /></span>;
                    })}
                    {!r.asks.length ? <span className="text-[12.5px] text-ink-faint">{r.status === "WORKING" ? "Looking…" : "—"}</span> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold text-ink">{r.title ?? r.need}</span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-ink-faint">{r.accountId && names.get(r.accountId) ? `${names.get(r.accountId)} · ` : ""}<DateText date={r.createdAt} relative /></span>
                  </span>
                  <span className={`hidden flex-none text-[13px] sm:block ${r.status === "SHORTLIST" ? "font-semibold text-[#24348f]" : "text-ink-muted"}`}>{standing(r.status, r.asks)}</span>
                  <ArrowRight className="h-4 w-4 flex-none text-ink-faint group-hover:text-ink" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
