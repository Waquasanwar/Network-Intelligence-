import { prisma } from "@/lib/db";
import { readAskLink } from "@/lib/ask-link";
import { answerByLink } from "@/server/actions/connect";
import { AgentMark } from "@/components/ui/agent-mark";
import { BrandMark } from "@/components/ui/brand-mark";
import { SubmitButton } from "@/components/ui/submit-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Amana is asking", robots: { index: false, follow: false } };

const DONE: Record<string, { title: string; body: string }> = {
  YES: { title: "Thank you. You said yes.", body: "Nothing is shared with the client until the team has looked at the shortlist. We will be in touch before any introduction." },
  NO: { title: "Thank you. Not this time.", body: "Nothing about you has been shared. Amana will keep you in mind for work that suits you better." },
  MORE: { title: "Thank you. We will come back to you.", body: "Someone from the team will answer your question before anything goes further." },
};

/**
 * Where a person answers Amana's question: would they like to be put forward? The link is the
 * proof, so no sign-in is needed, and the page shows only what they need to decide: the work,
 * never the client's name or anyone else's.
 */
export default async function AnswerPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const askId = readAskLink(token);
  const ask = askId ? await prisma.agentAsk.findUnique({ where: { id: askId }, include: { person: { select: { firstName: true, preferredName: true } }, run: { select: { title: true, status: true, tenant: { select: { name: true } } } } } }) : null;
  const open = !!ask && ["ASKING", "SHORTLIST"].includes(ask.run.status) && !ask.approvedAt;

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-[520px]">
        <div className="mb-6 flex items-center justify-center gap-2.5 text-ink"><BrandMark className="h-[20px] w-auto" /><span className="text-[15px] font-semibold">{ask?.run.tenant.name ?? "Amana Network"}</span></div>
        <section className="answer-card p-6 sm:p-8" data-answer-page>
          {!ask ? (
            <>
              <h1 className="text-[22px] font-semibold text-ink">This link is not valid</h1>
              <p className="mt-2 text-[14.5px] leading-[1.6] text-ink-muted">It may have been copied incompletely. Ask the person who sent it for a new one.</p>
            </>
          ) : (ask.status !== "PENDING" && ask.status !== "MORE") || !open ? (
            <div data-answered={ask.status}>
              <AgentMark size={40} />
              <h1 className="mt-4 text-[22px] font-semibold text-ink">{ask.status === "PENDING" ? "This request has closed" : DONE[ask.status].title}</h1>
              <p className="mt-2 text-[14.5px] leading-[1.6] text-ink-muted">{ask.status === "PENDING" ? "The team has moved on with this piece of work. Thank you all the same." : DONE[ask.status].body}</p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3"><AgentMark size={40} /><p className="text-[14px] text-ink-muted">Amana, for {ask.run.tenant.name}</p></div>
              <h1 className="mt-5 text-[22px] font-semibold leading-tight text-ink">Would you like to be put forward?</h1>
              <p className="mt-3 whitespace-pre-line text-[15px] leading-[1.65] text-ink">{ask.message}</p>
              <p className="mt-4 text-[13px] text-ink-faint">The work: {ask.run.title ?? "a piece of work"}</p>
              {ask.status === "MORE" ? <p className="mt-3 rounded-[12px] bg-surface-muted px-3 py-2 text-[13px] text-ink-muted">You asked to know more. The team will come back to you; you can still answer here.</p> : null}
              {sp.error ? <p role="alert" className="mt-3 text-[13px] text-risk">{sp.error === "busy" ? "Too many attempts. Wait a few minutes, then try again." : "This request has closed."}</p> : null}
              <form action={answerByLink} className="mt-6 space-y-3">
                <input type="hidden" name="t" value={token} />
                <SubmitButton name="choice" value="YES" className="w-full" pendingText="Sending…">Yes, put me forward</SubmitButton>
                <SubmitButton name="choice" value="NO" variant="secondary" className="w-full" pendingText="Sending…">Not now</SubmitButton>
                <details className="pt-1">
                  <summary className="cursor-pointer text-[13.5px] font-medium text-ink-muted">I would like to know more first</summary>
                  <textarea name="reply" maxLength={600} rows={3} placeholder="What would you like to know?" aria-label="Your question" className="mt-2 w-full rounded-[12px] border border-line bg-surface p-3 text-[14px]" />
                  <SubmitButton name="choice" value="MORE" variant="ghost" className="mt-2" pendingText="Sending…">Send my question</SubmitButton>
                </details>
              </form>
              <p className="mt-6 text-[12px] leading-[1.5] text-ink-faint">Your name and details are not shared with the client unless you say yes and the team approves the introduction.</p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
