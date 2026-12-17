import Link from "next/link";
import { MessageSquareText, ScanSearch, LockKeyhole, ThumbsUp, Handshake } from "lucide-react";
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
import { JourneyTrack, type RunStatus } from "@/components/domain/journey";

export const metadata = { title: "Introductions" };

/** Where a request stands, in a few words. */
function standing(status: string, asks: { status: string; approvedAt: Date | null }[]) {
  const pending = asks.filter((a) => a.status === "PENDING" || a.status === "MORE").length, yes = asks.filter((a) => a.status === "YES").length;
  if (status === "WORKING") return "Amana is looking";
  if (status === "ASKING") return yes ? `${yes} said yes · ${pending} to answer` : `Waiting on ${pending} ${pending === 1 ? "answer" : "answers"}`;
  if (status === "SHORTLIST") return `${yes} said yes · approve to introduce`;
  if (status === "INTRODUCED") return `${asks.filter((a) => a.approvedAt).length} introduced`;
  if (status === "FAILED") return "Stopped";
  return asks.length ? "Closed" : "Nobody fitted";
}

/** How an introduction works, in the order it happens. Shown under the box so a first request is never a guess. */
const HOW = [
  { icon: MessageSquareText, title: "You describe the need", body: "In your own words" },
  { icon: ScanSearch, title: "Amana finds who fits", body: "From the people your network knows" },
  { icon: LockKeyhole, title: "It asks them privately", body: "The client is never named" },
  { icon: ThumbsUp, title: "They say yes or not now", body: "One tap, on their phone" },
  { icon: Handshake, title: "You approve", body: "Then everyone is introduced" },
];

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
    { key: "move", title: "Your move", note: "People said yes. Nobody is introduced until you approve.", runs: yourMove },
    { key: "active", title: "Amana is on it", note: "Asking people and waiting for their answers.", runs: active },
    { key: "done", title: "Done", note: null, runs: done },
  ].filter((g) => g.runs.length);

  return (
    <>
      <PageHeader title="Who do you need?" description="Amana finds the people your network knows, asks them privately, and comes back with the ones who said yes.">
        <ConnectComposer action={startConnect} accounts={accounts} error={sp.error === "short" ? "Say a little more: the role, where, and for how long." : null} />
        {!copilotEnabled() ? <p className="mt-2.5 text-[12.5px] text-ink-faint">Running on the built-in matcher until the AI model is connected.</p> : null}
        <ol className="how" aria-label="How an introduction works">
          {HOW.map((h) => (
            <li key={h.title} className="how-beat">
              <span className="how-icon"><h.icon className="h-[18px] w-[18px]" aria-hidden="true" /></span>
              <span className="min-w-0"><span className="block text-[13px] font-semibold leading-tight text-ink">{h.title}</span><span className="mt-0.5 block text-[12px] leading-snug text-ink-faint">{h.body}</span></span>
            </li>
          ))}
        </ol>
      </PageHeader>

      {groups.map((g) => (
        <section key={g.key} className="mt-8" aria-labelledby={`g-${g.key}`}>
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
            <h2 id={`g-${g.key}`} className="text-[17px] font-semibold text-ink">{g.title} <span className="font-normal text-ink-faint">{g.runs.length}</span></h2>
            {g.note ? <p className="text-[13px] text-ink-faint">{g.note}</p> : null}
          </div>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3" data-runs>
            {g.runs.map((r) => {
              const answered = r.asks.filter((a) => a.status !== "PENDING").length;
              return (
                <li key={r.id} className="min-w-0">
                  <Link href={`/connect/${r.id}`} className={`req-card ${r.status === "SHORTLIST" ? "is-attention" : ""}`} data-run={r.status}>
                    <span className="block min-w-0">
                      <span className="req-title">{r.title ?? r.need}</span>
                      <span className="mt-1 block truncate text-[12.5px] text-ink-faint">{r.accountId && names.get(r.accountId) ? `${names.get(r.accountId)} · ` : ""}<DateText date={r.createdAt} relative /></span>
                    </span>
                    <JourneyTrack status={r.status as RunStatus} asked={r.asks.length} answered={answered} labels={false} className="mt-4" />
                    <span className="mt-3.5 flex items-center justify-between gap-3">
                      <span className={`min-w-0 truncate text-[13px] ${r.status === "SHORTLIST" ? "font-semibold text-[#24348f]" : "text-ink-muted"}`}>{standing(r.status, r.asks)}</span>
                      <span className="faces flex-none">
                        {r.asks.slice(0, 4).map((a) => {
                          const n = a.person.preferredName || fullName(a.person);
                          return <span key={a.person.id} data-state={a.approvedAt ? "INTRODUCED" : a.status} title={n}><Face name={n} photo={photoSrc(a.person)} size={30} /></span>;
                        })}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
