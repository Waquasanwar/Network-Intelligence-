"use server";
import { after } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { readAskLink } from "@/lib/ask-link";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { requireInternalAction, requireUser } from "@/server/session";
import { resolveMemberPerson } from "@/server/queries";
import { startRun, findAndAsk, recordAnswer, draftShortlist, approveIntroductions, type AskChoice } from "@/server/connector";

const CHOICES: AskChoice[] = ["YES", "NO", "MORE"];
const choiceOf = (v: FormDataEntryValue | null): AskChoice | null => (CHOICES.includes(String(v) as AskChoice) ? (String(v) as AskChoice) : null);

/** The team hands Amana a need. The page opens at once and fills in as Amana works. */
export async function startConnect(formData: FormData) {
  const user = await requireInternalAction();
  const need = String(formData.get("need") || "").trim();
  if (need.length < 10) redirect("/connect?error=short");
  const accountId = String(formData.get("accountId") || "") || null;
  const account = accountId ? await prisma.commercialAccount.findFirst({ where: { id: accountId, tenantId: user.tenantId }, select: { id: true } }) : null;
  const runId = await startRun({ tenantId: user.tenantId, need, accountId: account?.id ?? null, startedById: user.id });
  after(() => findAndAsk(runId)); // runs after the response is sent, so the page can show it working
  redirect(`/connect/${runId}`);
}

/** Draft the shortlist now from whoever has said yes, without waiting for the rest. */
export async function draftNow(formData: FormData) {
  const user = await requireInternalAction();
  const run = await prisma.agentRun.findFirst({ where: { id: String(formData.get("runId") || ""), tenantId: user.tenantId }, select: { id: true } });
  if (!run) redirect("/connect");
  await draftShortlist(run!.id);
  revalidatePath(`/connect/${run!.id}`);
}

/** The team approves the people it wants introduced. Nobody is introduced without this. */
export async function approveShortlist(formData: FormData) {
  const user = await requireInternalAction();
  const runId = String(formData.get("runId") || "");
  const askIds = formData.getAll("askId").map(String).filter(Boolean);
  await approveIntroductions({ tenantId: user.tenantId, runId, askIds, approvedById: user.id });
  revalidatePath(`/connect/${runId}`); revalidatePath("/connect");
}

/** Close a run that is no longer needed. */
export async function closeRun(formData: FormData) {
  const user = await requireInternalAction();
  const runId = String(formData.get("runId") || "");
  await prisma.agentRun.updateMany({ where: { id: runId, tenantId: user.tenantId, status: { in: ["ASKING", "SHORTLIST", "WORKING"] } }, data: { status: "CLOSED" } });
  await prisma.agentStep.create({ data: { runId, kind: "note", text: "Closed by the team." } }).catch(() => {});
  revalidatePath(`/connect/${runId}`); revalidatePath("/connect");
}

async function answered(askId: string, choice: AskChoice, reply: string | null) {
  const r = await recordAnswer(askId, choice, reply);
  if (r.runReady) after(() => draftShortlist(r.runReady!)); // the last answer is in: draft the shortlist
  return r.ok;
}

/** Answered from the private link: no sign-in, the link is the proof. */
export async function answerByLink(formData: FormData) {
  const token = String(formData.get("t") || "");
  if (!(await rateLimit("join", `ask:${clientIp(await headers())}`)).success) redirect(`/a/${encodeURIComponent(token)}?error=busy`);
  const askId = readAskLink(token);
  const choice = choiceOf(formData.get("choice"));
  if (!askId || !choice) redirect(`/a/${encodeURIComponent(token)}`);
  const ok = await answered(askId!, choice!, String(formData.get("reply") || "") || null);
  redirect(`/a/${encodeURIComponent(token)}${ok ? "" : "?error=closed"}`);
}

/** Answered by a signed-in member, from their own page. */
export async function answerInApp(formData: FormData) {
  const user = await requireUser();
  if (user.role !== "MEMBER") redirect("/member"); // only the member can answer for themselves
  const me = await resolveMemberPerson(user, null);
  const choice = choiceOf(formData.get("choice"));
  const ask = me && choice ? await prisma.agentAsk.findFirst({ where: { id: String(formData.get("askId") || ""), personId: me.id }, select: { id: true } }) : null;
  if (ask) await answered(ask.id, choice!, String(formData.get("reply") || "") || null);
  revalidatePath("/member");
  redirect("/member#amana-asks");
}
