import { PenLine, Search, Send, ShieldCheck, Check } from "lucide-react";
import type { AgentRunStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

/** The four steps of every introduction, the same everywhere they appear. */
export const STAGES = ["Looking", "Asking people", "Your approval", "Introduced"] as const;

const STAGE_OF: Record<AgentRunStatus, number> = { WORKING: 0, ASKING: 1, SHORTLIST: 2, INTRODUCED: 4, CLOSED: -1, FAILED: -1 };

/** Where a request stands: four segments, done, current or still to come. */
export function RunStages({ status, size = "md", reached = 0 }: { status: AgentRunStatus; size?: "sm" | "md"; reached?: number }) {
  const at = STAGE_OF[status];
  const stopped = at < 0;
  return (
    <ol className={cn("stages", size === "sm" && "is-sm", stopped && "is-stopped")} aria-label="Progress">
      {STAGES.map((label, i) => {
        const state = stopped ? (i < reached ? "done" : "todo") : i < at ? "done" : i === at ? "now" : "todo";
        return (
          <li key={label} className="stage" data-state={state} aria-current={state === "now" ? "step" : undefined}>
            <span className="stage-bar" aria-hidden="true" />
            {size === "md" ? <span className="stage-label">{state === "done" ? <Check className="h-3 w-3" aria-hidden="true" /> : null}{label}</span> : <span className="sr-only">{label}: {state === "done" ? "done" : state === "now" ? "now" : "to come"}</span>}
          </li>
        );
      })}
    </ol>
  );
}

const HOW = [
  { icon: PenLine, title: "You describe the need", body: "In plain words, the way you would tell a colleague." },
  { icon: Search, title: "Amana finds the people", body: "It searches your network and reads the evidence on each person." },
  { icon: Send, title: "It asks them privately", body: "The best few get a private link. Nobody is named to a client without their yes." },
  { icon: ShieldCheck, title: "You approve", body: "Only then are they introduced, and everyone is told." },
];

/** What Introductions does, in four steps, for anyone opening it for the first time. */
export function HowItWorks() {
  return (
    <ol className="how" aria-label="How it works">
      {HOW.map((h, i) => (
        <li key={h.title} className="how-step">
          <span className="how-num" aria-hidden="true">{i + 1}</span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[14px] font-semibold text-ink"><h.icon className="h-4 w-4 flex-none text-[#2c3d9f]" aria-hidden="true" />{h.title}</p>
            <p className="mt-1 text-[13px] leading-[1.5] text-ink-muted">{h.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
