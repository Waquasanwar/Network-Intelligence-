import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { fullName } from "@/lib/utils";
import { photoSrc } from "@/lib/photo-src";
import { signAskLink } from "@/lib/ask-link";
import { parseBrief } from "@/lib/demand";
import { ROUTE_LABELS } from "@/lib/labels";
import { requireInternal } from "@/server/session";
import { approveShortlist, draftNow, closeRun } from "@/server/actions/connect";
import { PageHeader } from "@/components/ui/page";
import { SubmitButton } from "@/components/ui/submit-button";
import { AgentMark } from "@/components/ui/agent-mark";
import { DateText } from "@/components/domain/date";
import { RunLive, CopyLink } from "@/components/domain/connect-live";
import { IntroMap, Face, type MapPerson } from "@/components/domain/intro-map";
import { JourneyTrack, Stage, type RunStatus } from "@/components/domain/journey";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireInternal();
  const run = await prisma.agentRun.findFirst({ where: { id: (await params).id, tenantId: user.tenantId }, select: { title: true } });
  return { title: run?.title ?? "Introductions" };
}

const WORD: Record<MapPerson["state"], string> = { PENDING: "Not answered yet", YES: "Said yes", NO: "Not now", MORE: "Has a question", INTRODUCED: "Introduced" };
const listNames = (n: string[]) => (n.length <= 1 ? n.join("") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * One request, the way it happened. At the top, the one thing Amana needs from you, if anything.
 * Then its work, beat by beat: what you asked, how it read it, where it looked, who it chose and
 * why, what they said, and the introduction. A picture of who it asked sits alongside.
 */
export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireInternal();
  const { id } = await params;
  const run = await prisma.agentRun.findFirst({
    where: { id, tenantId: user.tenantId },
    include: {
      steps: { orderBy: { createdAt: "asc" } },
      asks: { orderBy: { createdAt: "asc" }, include: { person: { select: { id: true, firstName: true, lastName: true, preferredName: true, headline: true, currentRole: true, primaryCity: true, photoUrl: true, privacy: true } } } },
    },
  });
  if (!run) notFound();
  const account = run.accountId ? await prisma.commercialAccount.findFirst({ where: { id: run.accountId, tenantId: user.tenantId }, select: { name: true } }) : null;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
  const nameOf = (p: { preferredName: string | null; firstName: string; lastName: string }) => p.preferredName || fullName(p);
  const people = run.asks.map((a) => ({ ask: a, name: nameOf(a.person), photo: photoSrc(a.person), state: (a.approvedAt ? "INTRODUCED" : a.status) as MapPerson["state"] }));
  const status = run.status as RunStatus;
  const live = status === "WORKING" || status === "ASKING";
  const yes = people.filter((p) => p.state === "YES");
  const waiting = people.filter((p) => p.state === "PENDING" || p.state === "MORE");
  const answered = people.filter((p) => p.state !== "PENDING");
  const introduced = people.filter((p) => p.state === "INTRODUCED");
  const to = account?.name ?? "the client";

  // How Amana read the need. Only what the words actually say; the rest is shown as open.
  const brief = parseBrief(run.need);
  const read: { label: string; open?: boolean }[] = [
    ...brief.capabilities.slice(0, 2).map((c) => ({ label: c })),
    ...(brief.engagementRoute ? [{ label: ROUTE_LABELS[brief.engagementRoute] }] : []),
    ...brief.sectors.slice(0, 1).map((s) => ({ label: s })),
    brief.locations.length ? { label: brief.locations.join(" / ") } : { label: "Where?", open: true },
    brief.durationMonths ? { label: plural(brief.durationMonths, "month") } : { label: "How long?", open: true },
    brief.startBy ? { label: brief.startBy === "ASAP" ? "Starts as soon as possible" : `Starts ${brief.startBy}` } : { label: "Start date?", open: true },
    ...(brief.headcount > 1 ? [{ label: `${brief.headcount} people` }] : []),
  ];

  // Where it looked, from its own log.
  const searches = run.steps.filter((s) => s.kind === "search");
  const reads = run.steps.filter((s) => s.kind === "read");
  const found = Math.max(0, ...searches.map((s) => Number(/(\d+) found/.exec(s.text)?.[1] ?? 0)));
  const others = Math.min(18, Math.max(0, found - people.length));

  // Which beat Amana is on. Everything before it is done; a closed or failed run stops where it stopped.
  const at = { WORKING: 2, ASKING: 4, SHORTLIST: 5, INTRODUCED: 7, CLOSED: people.length ? 4 : 3, FAILED: 2 }[status];
  const stopped = status === "CLOSED" || status === "FAILED";
  const beat = (i: number) => (i < at ? "done" : i === at ? (stopped ? "off" : "now") : stopped ? "off" : "next") as "done" | "now" | "next" | "off";

  return (
    <>
      <RunLive active={live} />
      <PageHeader
        title={run.title ?? "A request"}
        description={<>{account ? <>For <span className="font-semibold text-ink">{account.name}</span> · </> : null}Started <DateText date={run.createdAt} relative /></>}
        actions={<JourneyTrack status={status} asked={people.length} answered={answered.length} className="w-full sm:w-[360px]" />}
      >
        <div data-run-status={run.status}>
          {status === "SHORTLIST" && yes.length ? (
            <form action={approveShortlist} className="your-move" id="your-move" data-approve>
              <input type="hidden" name="runId" value={run.id} />
              <div className="flex items-start gap-3">
                <AgentMark size={36} />
                <div className="min-w-0">
                  <p className="text-[17px] font-semibold leading-snug text-ink">{yes.length === 1 ? `${yes[0].name} said yes.` : `${yes.length} people said yes.`} Introduce them to {to}?</p>
                  <p className="mt-0.5 text-[13px] text-ink-muted">Untick anyone you would rather not put forward. Here is what {to === "the client" ? "the client" : to} will see.</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {yes.map((p) => (
                  <label key={p.ask.id} className="pick">
                    <input type="checkbox" name="askId" value={p.ask.id} defaultChecked className="mt-3 h-4 w-4 flex-none accent-[#24348f]" />
                    <Face name={p.name} photo={p.photo} size={42} />
                    <span className="min-w-0">
                      <span className="block text-[14.5px] font-semibold text-ink">{p.name}</span>
                      <span className="mt-0.5 block text-[13px] leading-[1.5] text-ink-muted">“{p.ask.pitch}”</span>
                    </span>
                  </label>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12.5px] text-ink-faint">Each person and {to === "the client" ? "the client" : to} are told once you approve.</p>
                <SubmitButton pendingText="Introducing…">Approve and introduce</SubmitButton>
              </div>
            </form>
          ) : (
            <div className="now-card" data-now-card>
              <AgentMark size={36} />
              <div className="min-w-0 flex-1">
                <p className="text-[15.5px] font-semibold text-ink" data-now>
                  {status === "WORKING" ? "Amana is searching your network and reading the likeliest records."
                    : status === "ASKING" ? (waiting.length === people.length ? `Amana asked ${listNames(people.map((p) => p.ask.person.firstName))}. Waiting for their answers.` : `${plural(yes.length, "person", "people")} said yes. Still waiting on ${listNames(waiting.map((p) => p.ask.person.firstName))}.`)
                    : status === "INTRODUCED" ? `${listNames(introduced.map((p) => p.name))} ${introduced.length === 1 ? "has" : "have"} been introduced.`
                    : status === "FAILED" ? "Something went wrong while looking."
                    : people.length ? "This request is closed." : "Nobody in your network fits this yet."}
                </p>
                <p className="mt-0.5 text-[13px] text-ink-muted">
                  {status === "WORKING" ? "This takes a few seconds. You can leave this page; it carries on."
                    : status === "ASKING" ? "Send each person their private link below. Amana comes back to you when they answer."
                    : status === "INTRODUCED" ? `They${account ? ` and ${account.name}` : ""} have been told. Nothing more is needed from you.`
                    : status === "FAILED" ? "Start the request again, or describe it more broadly."
                    : people.length ? "Nobody else will be asked." : "Invite someone who fits, or ask a trusted member who they know."}
                </p>
              </div>
              {(status === "ASKING" && yes.length) || live ? (
                <div className="flex flex-wrap gap-2">
                  {status === "ASKING" && yes.length ? <form action={draftNow}><input type="hidden" name="runId" value={run.id} /><SubmitButton variant="secondary" size="sm" pendingText="Drafting…">Don’t wait, draft the shortlist</SubmitButton></form> : null}
                  {live ? <form action={closeRun}><input type="hidden" name="runId" value={run.id} /><SubmitButton variant="ghost" size="sm" pendingText="Closing…">Close</SubmitButton></form> : null}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <aside className="xl:sticky xl:top-6 xl:order-last" aria-labelledby="map-title">
          <h2 id="map-title" className="mb-2.5 text-[15px] font-semibold text-ink">Who Amana asked</h2>
          <IntroMap client={account?.name ?? null} people={people.map((p) => ({ id: p.ask.id, name: p.name, photo: p.photo, state: p.state }))} working={status === "WORKING"} />
        </aside>

        <section aria-labelledby="journey-title" className="min-w-0">
          <h2 id="journey-title" className="mb-2.5 text-[15px] font-semibold text-ink">How Amana worked</h2>
          <ol className="journey" aria-live="polite">
            <Stage state="done" title="You asked" meta={<DateText date={run.createdAt} relative />}>
              <p className="said">{run.need}</p>
            </Stage>

            <Stage state={beat(1)} title="Amana read the need">
              <ul className="flex flex-wrap gap-1.5" aria-label="What Amana understood">
                {read.map((r) => <li key={r.label} className={`read-chip ${r.open ? "is-open" : ""}`}>{r.label}</li>)}
              </ul>
            </Stage>

            <Stage state={beat(2)} title={status === "WORKING" ? "Searching your network…" : "Searched your network"} meta={searches.length ? `${plural(searches.length, "search", "searches")}${reads.length ? ` · ${plural(reads.length, "record")} read` : ""}` : null}>
              {found || people.length ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="considered" aria-hidden="true">
                    {people.map((p) => <Face key={p.ask.id} name={p.name} photo={p.photo} size={30} />)}
                    {Array.from({ length: others }, (_, i) => <span key={i} className="considered-dot" />)}
                  </span>
                  <span className="text-[13px] text-ink-muted">{found ? `${plural(found, "person", "people")} came up` : null}{found && people.length ? "; " : ""}{people.length ? `${people.length} chosen` : ""}</span>
                </div>
              ) : status === "WORKING" ? <p className="text-[13px] text-ink-muted">Looking now.</p> : null}
              <details className="mt-2.5">
                <summary className="cursor-pointer text-[12.5px] font-medium text-[#24348f]">Every step Amana took ({run.steps.length})</summary>
                <ol className="mt-2 space-y-1.5 border-l border-line pl-3" data-steps>
                  {run.steps.map((st) => <li key={st.id} className="text-[12.5px] leading-[1.45] text-ink-muted" data-step={st.kind}>{st.text} <span className="text-ink-faint">· <DateText date={st.createdAt} relative /></span></li>)}
                </ol>
                {run.summary ? <p className="mt-2 text-[12px] text-ink-faint">{run.summary}</p> : null}
                <p className="mt-1 text-[11.5px] text-ink-faint">{run.mode === "ai" ? "Worked with the AI model." : "Worked with the built-in matcher."}</p>
              </details>
            </Stage>

            <Stage state={beat(3)} title={people.length ? `Chose ${plural(people.length, "person", "people")} and asked them privately` : status === "CLOSED" ? "Nobody fitted" : "Choose and ask privately"} meta={people.length ? "The client is never named to them" : null}>
              {people.length ? (
                <ul className="space-y-2.5" data-asks>
                  {people.map((p) => (
                    <li key={p.ask.id} className="person-card" data-ask={p.ask.status}>
                      <div className="flex items-start gap-3">
                        <Face name={p.name} photo={p.photo} size={44} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                            <Link href={`/network/${p.ask.person.id}`} className="text-[15px] font-semibold text-ink hover:underline">{p.name}</Link>
                            <span className="state-pill" data-state={p.state}>{WORD[p.state]}</span>
                          </div>
                          <p className="text-[13px] text-ink-faint">{[p.ask.person.headline || p.ask.person.currentRole, p.ask.person.primaryCity].filter(Boolean).join(" · ")}</p>
                          {p.ask.why ? <p className="why"><span className="font-semibold text-ink">Why: </span>{p.ask.why}</p> : null}
                          {p.ask.reply ? <p className="mt-2 text-[13.5px] text-ink"><span className="font-semibold">They wrote: </span>{p.ask.reply}</p> : null}
                          {p.state === "PENDING" || p.state === "MORE" ? (
                            <details className="mt-2.5">
                              <summary className="cursor-pointer text-[13px] font-medium text-[#24348f]">Send {p.ask.person.firstName} their private link</summary>
                              <p className="mt-2 rounded-[14px] bg-surface-muted px-3 py-2 text-[13px] leading-[1.55] text-ink-muted">{p.ask.message}</p>
                              <div className="mt-2"><CopyLink url={`${origin}/a/${signAskLink(p.ask.id)}`} label={`Answer link for ${p.name}`} /></div>
                            </details>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : status === "CLOSED" ? <p className="text-[13px] text-ink-muted">Nobody in the network matched. Invite someone who does, or ask a trusted member who they know.</p> : null}
            </Stage>

            <Stage state={beat(4)} title={status === "ASKING" ? "Waiting for answers" : "Answers"} meta={people.length ? `${answered.length} of ${people.length} answered` : null}>
              {people.length && at >= 4 ? (
                <div className="answers" role="img" aria-label={people.map((p) => `${p.name}: ${WORD[p.state].toLowerCase()}`).join("; ")}>
                  {people.map((p) => <span key={p.ask.id} className="answers-seg" data-state={p.state} title={`${p.name}: ${WORD[p.state]}`} />)}
                </div>
              ) : null}
            </Stage>

            <Stage state={beat(5)} title={status === "SHORTLIST" ? "Waiting for your approval" : "Your approval"} meta={status === "SHORTLIST" ? <a href="#your-move" className="font-semibold text-[#24348f]">Review above</a> : null}>
              {status === "SHORTLIST" ? <p className="text-[13px] text-ink-muted">Nobody is introduced until you approve.</p> : at < 5 && !stopped ? <p className="text-[13px] text-ink-faint">Amana brings you the people who said yes. Nobody is introduced without your approval.</p> : null}
            </Stage>

            <Stage state={beat(6)} title="Introduced">
              {status === "INTRODUCED" ? <p className="text-[13px] text-ink-muted">{listNames(introduced.map((p) => p.ask.person.firstName))} and {to} have been told.</p> : !stopped ? <p className="text-[13px] text-ink-faint">Each person and the client are told.</p> : null}
            </Stage>
          </ol>
        </section>
      </div>
    </>
  );
}
