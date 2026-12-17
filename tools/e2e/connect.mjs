import { launch, session, step, assert, sql, BASE, DIR, summary } from "./lib.mjs";

/**
 * The connector agent, end to end: the team hands Amana a need, Amana looks and asks the best few
 * people privately, they answer from their own link without signing in, Amana drafts the
 * shortlist, and nobody is introduced until the team approves. Runs on whichever engine is set up
 * (the AI model, or the built-in matcher without a key); the guarantees are the same.
 */
const b = await launch();
const tenant = sql(`select "tenantId" from "User" where email='waqas@networkintelligence.local'`);
const account = sql(`select id || '|' || name from "CommercialAccount" where "tenantId"='${tenant}' order by name limit 1`).split("|");
const o = await session(b, "waqas@networkintelligence.local");
const stranger = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, extraHTTPHeaders: { "x-real-ip": `203.0.113.${Math.floor(Math.random() * 250) + 1}` } }); const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message)); return p; };
const status = async () => o.locator("[data-run-status]").getAttribute("data-run-status");
let runId = "", links = [];

await step("signed out, the control room is closed and a forged answer link shows nothing", null, async () => {
  const p = await stranger();
  await p.goto(`${BASE}/connect`, { waitUntil: "networkidle" }); assert(/\/login/.test(p.url()), "sent to sign in, at " + p.url());
  await p.goto(`${BASE}/a/not-a-real-link`, { waitUntil: "networkidle" });
  assert(await p.getByText("This link is not valid").isVisible(), "forged link refused");
  await p.context().close();
});

await step("the team hands Amana a need; it looks, then asks the best few privately", o, async () => {
  await o.goto(`${BASE}/connect`, { waitUntil: "networkidle" });
  await o.fill('textarea[name="need"]', "Interim programme director for a core banking transformation in Dubai, six months, starting March");
  if (account[0]) await o.selectOption('select[name="accountId"]', account[0]);
  await Promise.all([o.waitForURL(/\/connect\/c/), o.getByRole("button", { name: "Ask Amana to find someone" }).click()]);
  runId = new URL(o.url()).pathname.split("/").pop();
  await o.waitForSelector('[data-run-status="ASKING"], [data-run-status="CLOSED"], [data-run-status="FAILED"]', { timeout: 120000 });
  assert((await status()) === "ASKING", "Amana is waiting for answers, got " + (await status()));
  assert(await o.locator('[data-step="search"]').count(), "a search step is shown");
  const asked = await o.locator('[data-step="ask"]').count();
  assert(asked >= 1 && asked <= 4, `asked between one and four people, asked ${asked}`);
  assert(Number(sql(`select count(*) from "AgentAsk" where "runId"='${runId}'`)) === asked, "every ask is recorded");
  links = await o.locator('input[aria-label^="Answer link"]').evaluateAll((els) => els.map((e) => e.value));
  assert(links.length === asked, "a private link for each person asked");
  assert(!links.some((l) => l.includes(runId) || /cm[a-z0-9]{20}/.test(l.split("/a/")[1])), "the link shows no ids");
  await o.screenshot({ path: `${DIR}/connect-asking.png`, fullPage: true });
});

await step("a person answers from their link, without signing in, and sees nothing about the client", null, async () => {
  for (const [i, link] of links.entries()) {
    const p = await stranger();
    await p.goto(link, { waitUntil: "networkidle" });
    assert(await p.getByText("Would you like to be put forward?").isVisible(), "the question is shown");
    if (account[1]) assert(!(await p.locator("body").innerText()).includes(account[1]), "the client is not named");
    if (i === 0) await p.screenshot({ path: `${DIR}/connect-answer.png` });
    await p.getByRole("button", { name: i === links.length - 1 && links.length > 1 ? "Not now" : "Yes, put me forward" }).click();
    await p.waitForSelector("[data-answered]");
    if (p.errs.length) throw new Error(p.errs.join("; "));
    await p.context().close();
  }
  // An edited link opens nothing.
  const p = await stranger(); await p.goto(links[0].slice(0, -3) + "abc", { waitUntil: "networkidle" });
  assert(await p.getByText("This link is not valid").isVisible(), "edited link refused"); await p.context().close();
});

await step("Amana drafts an anonymised shortlist; nobody is introduced before approval", o, async () => {
  await o.goto(`${BASE}/connect/${runId}`, { waitUntil: "networkidle" });
  await o.waitForSelector('[data-run-status="SHORTLIST"]', { timeout: 120000 });
  assert(sql(`select count(*) from "AgentAsk" where "runId"='${runId}' and "approvedAt" is not null`) === "0", "nobody introduced yet");
  const pitches = sql(`select coalesce(pitch,'') from "AgentAsk" a join "Person" p on p.id=a."personId" where "runId"='${runId}' and a.status='YES' and position(p."lastName" in coalesce(pitch,''))>0`);
  assert(!pitches, "the client's line never carries the person's surname");
  await o.screenshot({ path: `${DIR}/connect-shortlist.png`, fullPage: true });
});

await step("the team approves; the people are told, the client is told, and it is audited", o, async () => {
  await o.getByRole("button", { name: "Approve and introduce" }).click();
  await o.waitForSelector('[data-run-status="INTRODUCED"]', { timeout: 30000 });
  const yes = Number(sql(`select count(*) from "AgentAsk" where "runId"='${runId}' and status='YES'`));
  assert(Number(sql(`select count(*) from "AgentAsk" where "runId"='${runId}' and "approvedAt" is not null`)) === yes, "everyone who said yes was introduced");
  assert(Number(sql(`select count(*) from "AgentNote" where key in (select 'introduced:' || id from "AgentAsk" where "runId"='${runId}' and status='YES')`)) === yes, "each person is told");
  if (account[0]) assert(Number(sql(`select count(*) from "AgentNote" where key like 'shortlist:${runId}:%'`)) === 1, "the client is told");
  assert(Number(sql(`select count(*) from "AuditLog" where action='introduction.approve' and "entityId"='${runId}'`)) === 1, "approval audited");
});

await step("after the introduction, an answer link can no longer change anything", null, async () => {
  const p = await stranger(); await p.goto(links[0], { waitUntil: "networkidle" });
  assert(await p.locator("[data-answered]").count(), "shows the settled state");
  assert(!(await p.getByRole("button", { name: "Yes, put me forward" }).count()), "no answer buttons");
  await p.context().close();
});

if (o.errs.length) console.log("page errors:", o.errs.join("; "));
if (runId) {
  sql(`delete from "AgentNote" where key in (select 'introduced:' || id from "AgentAsk" where "runId"='${runId}')`);
  sql(`delete from "AgentNote" where key like 'shortlist:${runId}:%'`);
  sql(`delete from "AgentRun" where id='${runId}'`);
}
summary(); await b.close();
