import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The shape of every introduction, the same four beats wherever it is shown: Amana asks people
 * privately, they answer, you approve, everyone is introduced. A request is somewhere on that
 * line, and the track says where at a glance. Still; the only colour is progress.
 */

export type RunStatus = "WORKING" | "ASKING" | "SHORTLIST" | "INTRODUCED" | "CLOSED" | "FAILED";
type Beat = "done" | "now" | "next" | "off";

const BEATS = ["Asked", "Answers", "Your approval", "Introduced"] as const;

/** How far a request has come, beat by beat. `answered` is the share of people who have replied. */
export function beats(status: RunStatus, asked: number): Beat[] {
  switch (status) {
    case "WORKING": return ["now", "next", "next", "next"];
    case "ASKING": return ["done", "now", "next", "next"];
    case "SHORTLIST": return ["done", "done", "now", "next"];
    case "INTRODUCED": return ["done", "done", "done", "done"];
    case "FAILED": return ["off", "off", "off", "off"];
    default: return asked ? ["done", "off", "off", "off"] : ["off", "off", "off", "off"];
  }
}

export function JourneyTrack({ status, asked, answered = 0, labels = true, className }: { status: RunStatus; asked: number; answered?: number; labels?: boolean; className?: string }) {
  const b = beats(status, asked);
  return (
    <ol className={cn("jtrack", labels && "has-labels", className)} aria-label={`Progress: ${BEATS.map((l, i) => `${l} ${b[i] === "done" ? "done" : b[i] === "now" ? "in progress" : b[i] === "off" ? "not reached" : "to come"}`).join(", ")}`}>
      {BEATS.map((label, i) => (
        <li key={label} className="jtrack-beat" data-beat={b[i]}>
          <span className="jtrack-bar">
            {b[i] === "now" && i === 1 && asked ? <span className="jtrack-fill" style={{ width: `${Math.max(8, Math.round((answered / asked) * 100))}%` }} /> : null}
          </span>
          {labels ? <span className="jtrack-label">{label}</span> : null}
        </li>
      ))}
    </ol>
  );
}

/** One beat of Amana's work, told as it happened: a dot on the rail, a title, and what it found. */
export function Stage({ state, title, meta, children, id }: { state: "done" | "now" | "next" | "off"; title: React.ReactNode; meta?: React.ReactNode; children?: React.ReactNode; id?: string }) {
  return (
    <li className="jstage" data-stage={state} id={id}>
      <span className="jstage-dot" aria-hidden="true">
        {state === "done" ? <Check className="h-3.5 w-3.5" strokeWidth={2.75} /> : state === "off" ? <X className="h-3 w-3" strokeWidth={2.5} /> : null}
      </span>
      <div className="jstage-body">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h3 className="jstage-title">{title}</h3>
          {meta ? <span className="jstage-meta">{meta}</span> : null}
        </div>
        {children ? <div className="jstage-content">{children}</div> : null}
      </div>
    </li>
  );
}
