"use client";
import { useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useFormStatus } from "react-dom";
import { AgentMark } from "@/components/ui/agent-mark";

const EXAMPLES = [
  "Interim CFO for an energy company in Dubai, six months, starting March",
  "Cyber security lead in Riyadh, two days a week",
  "Programme director to recover a core banking migration, Abu Dhabi",
];

function Send() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#24348f] px-5 text-[14px] font-semibold text-white hover:bg-[#1d2a78] disabled:opacity-60">
      {pending ? "Starting…" : <>Find people <ArrowUp className="h-4 w-4 rotate-45" aria-hidden="true" /></>}
    </button>
  );
}

/** One box to say who you need, with examples to start from and the client it is for. */
export function ConnectComposer({ action, accounts, error }: { action: (f: FormData) => Promise<void>; accounts: { id: string; name: string }[]; error?: string | null }) {
  const [need, setNeed] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  return (
    <form action={action} className="connect-box" data-connect-composer>
      <div className="flex items-start gap-3">
        <span className="mt-0.5"><AgentMark size={32} /></span>
        <div className="min-w-0 flex-1">
          <label htmlFor="need" className="block text-[16px] font-semibold text-ink">Who do you need?</label>
          <textarea
            ref={box} id="need" name="need" required minLength={10} maxLength={2000} rows={3} value={need}
            onChange={(e) => setNeed(e.target.value)}
            placeholder="The role, where, for how long, and anything fixed such as the start date"
            className="mt-2 w-full resize-none bg-transparent text-[16px] leading-[1.55] text-ink outline-none placeholder:text-ink-faint"
          />
        </div>
      </div>
      {error ? <p role="alert" className="mt-1 pl-11 text-[13px] text-risk">{error}</p> : null}
      {!need ? (
        <div className="mt-2 flex flex-wrap gap-2 pl-11" aria-label="Examples">
          {EXAMPLES.map((e) => <button key={e} type="button" className="chip" onClick={() => { setNeed(e); box.current?.focus(); }}>{e}</button>)}
        </div>
      ) : null}
      <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex items-center gap-2 text-[13.5px] text-ink-muted">
          For
          <select name="accountId" defaultValue="" className="h-9 rounded-full border border-line bg-surface px-3 text-[13.5px] text-ink">
            <option value="">No client yet</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <Send />
      </div>
    </form>
  );
}
