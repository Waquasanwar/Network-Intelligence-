"use client";
import { useRef, useState } from "react";
import { ArrowUp, Building2 } from "lucide-react";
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
    <button type="submit" disabled={pending} className="aura-send">
      {pending ? "Starting…" : <>Find people <ArrowUp className="h-4 w-4" aria-hidden="true" /></>}
    </button>
  );
}

/**
 * Where an introduction starts: say who you need, in your own words, and who it is for. The box
 * carries Amana's aura because this is where you hand it the work; everything else stays flat.
 */
export function ConnectComposer({ action, accounts, error }: { action: (f: FormData) => Promise<void>; accounts: { id: string; name: string }[]; error?: string | null }) {
  const [need, setNeed] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  return (
    <form action={action} className="aura-box" data-connect-composer>
      <div className="flex items-start gap-3">
        <span className="mt-1"><AgentMark size={32} /></span>
        <textarea
          ref={box} id="need" name="need" required minLength={10} maxLength={2000} rows={3} value={need}
          onChange={(e) => setNeed(e.target.value)}
          aria-label="Who do you need?"
          placeholder="Describe the role, where, and for how long."
          className="min-h-[84px] min-w-0 flex-1 resize-none bg-transparent pt-1.5 text-[17px] leading-[1.5] text-ink outline-none placeholder:text-ink-faint"
        />
      </div>
      {error ? <p role="alert" className="mt-1 text-[13px] text-risk sm:pl-11">{error}</p> : null}
      {!need ? (
        <div className="aura-ideas sm:pl-11" aria-label="Examples">
          {EXAMPLES.map((e) => <button key={e} type="button" className="aura-idea" onClick={() => { setNeed(e); box.current?.focus(); }}>{e}</button>)}
        </div>
      ) : null}
      <div className="aura-foot">
        <label className="aura-for">
          <Building2 className="h-4 w-4 flex-none text-ink-faint" aria-hidden="true" />
          <select name="accountId" defaultValue="" aria-label="For which client">
            <option value="">No client yet</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>For {a.name}</option>)}
          </select>
        </label>
        <Send />
      </div>
    </form>
  );
}
