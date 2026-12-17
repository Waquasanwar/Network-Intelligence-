import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { fullName } from "@/lib/utils";
import { photoSrc } from "@/lib/photo-src";
import { signAskLink } from "@/lib/ask-link";
import { requireInternal } from "@/server/session";
import { approveShortlist, draftNow, closeRun } from "@/server/actions/connect";
import { PageHeader } from "@/components/ui/page";
import { SubmitButton } from "@/components/ui/submit-button";
import { DateText } from "@/components/domain/date";
import { RunLive, CopyLink } from "@/components/domain/connect-live";
import { IntroMap, Face, type MapPerson } from "@/components/domain/intro-map";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireInternal();
  const run = await prisma.agentRun.findFirst({ where: { id: (await params).id, tenantId: user.tenantId }, select: { title: true } });
  return { title: run?.title ?? "Introductions" };
}

const WORD: Record<MapPerson["state"], string> = { PENDING: "Not answered yet", YES: "Said yes", NO: "Not now", MORE: "Has a question", INTRODUCED: "Introduced" };
const listNames = (n: string[]) => (n.length <= 1 ? n.join("") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);

/**
 * One request, the way it is lived: what Amana needs from you (if anything), a picture of who it
 * asked and where each stands, and why it chose them. Its working log is kept to one side.
 */
export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireInternal();
  const { id } = await params;
  const run = await prisma.agentRun.findFirst({
    where: { id, tenantId: user.tenantId },
    include: {
      steps: { orderBy: { createdAt: "desc" } },
      asks: { orderBy: { createdAt: "asc" }, include: { person: { select: { id: true, firstName: true, lastName: true, preferredName: true, headline: true, currentRole: true, primaryCity: true, photoUrl: true, privacy: true } } } },
    },
  });
  if (!run) notFound();
  const account = run.accountId ? await prisma.commercialAccount.findFirst({ where: { id: run.accountId, tenantId: user.tenantId }, select: { name: true } }) : null;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
  const nameOf = (p: { preferredName: string | null; firstName: string; lastName: string }) => p.preferredName || fullName(p);
  const people = run.asks.map((a) => ({ ask: a, name: nameOf(a.person), photo: photoSrc(a.person), state: (a.approvedAt ? "INTRODUCED" : a.status) as MapPerson["state"] }));
  const live = run.status === "WORKING" || run.status === "ASKING";
  const yes = people.filter((p) => p.state === "YES");
  const waiting = people.filter((p) => p.state === "PENDING" || p.state === "MORE");
  const introduced = people.filter((p) => p.state === "INTRODUCED");
  const to = account?.name ?? "the client";

  return (
    <>
      <RunLive active={live} />
      <PageHeader title={run.title ?? "A request"} description={<>{account ? <>For <span className="font-semibold text-ink">{account.name}</span> · </> : null}<DateText date={run.createdAt} relative />{run.need.trim() !== (run.title ?? "") ? <span className="mt-1 block">“{run.need}”</span> : null}</>}>
        <div data-run-status={run.status}>
          {run.status === "SHORTLIST" && yes.length ? (
            <form action={approveShortlist} className="your-move" data-approve>
              <input type="hidden" name="runId" value={run.id} />
              <div className="min-w-0 flex-1 basis-[420px]">
                <span className="your-move-tag">Your move</span>
                <p className="text-[16px] font-semibold text-ink">{yes.length === 1 ? `${yes[0].name} said yes.` : `${yes.length} people said yes.`} Introduce {yes.length === 1 ? "them" : "them"} to {to}?</p>
                <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                  {yes.map((p) => (
                    <label key={p.ask.id} className="flex cursor-pointer items-start gap-3 rounded-[14px] border border-line p-3 has-[input:checked]:border-[#24348f]">
                      <input type="checkbox" name="askId" value={p.ask.id} defaultChecked className="mt-3 h-4 w-4 flex-none accent-[#24348f]" />
                      <Face name={p.name} photo={p.photo} size={40} />
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold text-ink">{p.name}</span>
                        <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-ink-muted">{to === "the client" ? "The client" : to} sees: “{p.ask.pitch}”</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <SubmitButton pendingText="Introducing…">Approve and introduce</SubmitButton>
            </form>
          ) : (
            <div className="your-move is-quiet">
              <div className="min-w-0">
                <span className="your-move-tag">{run.status === "INTRODUCED" ? "Done" : run.status === "CLOSED" || run.status === "FAILED" ? "Closed" : run.status === "ASKING" ? "Waiting for answers" : "Amana is working"}</span>
                <p className="text-[15px] font-medium text-ink" data-now>
                  {run.status === "WORKING" ? "Amana is searching your network and reading the records of the likeliest people."
                    : run.status === "ASKING" ? `${waiting.length === people.length ? `Amana asked ${listNames(people.map((p) => p.ask.person.firstName))}.` : `Still waiting on ${listNames(waiting.map((p) => p.ask.person.firstName))}.`} Send each their private link below; Amana comes back to you when they answer.`
                    : run.status === "INTRODUCED" ? `${listNames(introduced.map((p) => p.name))} ${introduced.length === 1 ? "has" : "have"} been introduced. They${account ? ` and ${account.name}` : ""} have been told.`
                    : run.status === "FAILED" ? "Something went wrong while looking. Start the request again."
                    : people.length ? "This request is closed." : "Nobody in your network fits this yet. Invite someone who does, or ask a member who they know."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {run.status === "ASKING" && yes.length ? <form action={draftNow}><input type="hidden" name="runId" value={run.id} /><SubmitButton variant="secondary" size="sm" pendingText="Drafting…">Don’t wait, draft the shortlist</SubmitButton></form> : null}
                {live ? <form action={closeRun}><input type="hidden" name="runId" value={run.id} /><SubmitButton variant="ghost" size="sm" pendingText="Closing…">Close</SubmitButton></form> : null}
              </div>
            </div>
          )}
        </div>
      </PageHeader>

      <IntroMap client={account?.name ?? null} people={people.map((p) => ({ id: p.ask.id, name: p.name, photo: p.photo, state: p.state }))} working={run.status === "WORKING"} />

      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="chosen">
          <h2 id="chosen" className="mb-2.5 text-[15px] font-semibold text-ink">Who Amana chose, and why</h2>
          {!people.length ? <p className="text-[13.5px] text-ink-muted">{run.status === "WORKING" ? "Amana is still choosing." : "Nobody yet."}</p> : (
            <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface" data-asks>
              {people.map((p) => (
                <li key={p.ask.id} className="p-4 sm:p-5" data-ask={p.ask.status}>
                  <div className="flex items-start gap-3.5">
                    <Face name={p.name} photo={p.photo} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <Link href={`/network/${p.ask.person.id}`} className="text-[15px] font-semibold text-ink hover:underline">{p.name}</Link>
                        <span className={`text-[12.5px] font-semibold ${p.state === "YES" || p.state === "INTRODUCED" ? "text-teal" : p.state === "MORE" ? "text-amber" : "text-ink-faint"}`}>{WORD[p.state]}</span>
                      </div>
                      <p className="text-[13px] text-ink-muted">{[p.ask.person.headline || p.ask.person.currentRole, p.ask.person.primaryCity].filter(Boolean).join(" · ")}</p>
                      {p.ask.why ? <p className="mt-2 text-[13.5px] leading-[1.5] text-ink">{p.ask.why}</p> : null}
                      {p.ask.reply ? <p className="mt-2 text-[13.5px] text-ink"><span className="font-semibold">They wrote: </span>{p.ask.reply}</p> : null}
                      {p.state === "PENDING" || p.state === "MORE" ? (
                        <details className="mt-2.5">
                          <summary className="cursor-pointer text-[13px] font-medium text-[#24348f]">Send {p.ask.person.firstName} their private link</summary>
                          <p className="mt-2 rounded-[12px] bg-surface-muted px-3 py-2 text-[13px] leading-[1.55] text-ink-muted">{p.ask.message}</p>
                          <div className="mt-2"><CopyLink url={`${origin}/a/${signAskLink(p.ask.id)}`} label={`Answer link for ${p.name}`} /></div>
                        </details>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside aria-labelledby="working">
          <h2 id="working" className="mb-2.5 text-[15px] font-semibold text-ink">How Amana worked</h2>
          <div className="rounded-[18px] border border-line bg-surface p-4">
            {run.summary ? <p className="mb-3 border-b border-line pb-3 text-[13px] leading-[1.5] text-ink-muted">{run.summary}</p> : null}
            <ol className="space-y-2.5" data-steps aria-live="polite">
              {run.steps.slice(0, 5).map((st) => (
                <li key={st.id} className="text-[13px] leading-[1.45] text-ink" data-step={st.kind}>{st.text} <span className="text-[11.5px] text-ink-faint">· <DateText date={st.createdAt} relative /></span></li>
              ))}
            </ol>
            {run.steps.length > 5 ? (
              <details className="mt-3">
                <summary className="cursor-pointer text-[12.5px] font-medium text-[#24348f]">Every step ({run.steps.length})</summary>
                <ol className="mt-2.5 space-y-2.5">
                  {run.steps.slice(5).map((st) => <li key={st.id} className="text-[12.5px] leading-[1.45] text-ink-muted" data-step={st.kind}>{st.text}</li>)}
                </ol>
              </details>
            ) : null}
            <p className="mt-3 border-t border-line pt-3 text-[11.5px] text-ink-faint">{run.mode === "ai" ? "Worked with the AI model." : "Worked with the built-in matcher."}</p>
          </div>
        </aside>
      </div>
    </>
  );
}
