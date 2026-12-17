import type { CSSProperties } from "react";
import { Building2, Check, X, HelpCircle, Handshake, Clock } from "lucide-react";
import { AgentMark } from "@/components/ui/agent-mark";
import { cn } from "@/lib/utils";

/**
 * An introduction as a picture. The client (or the need) on one side, Amana in the middle, and the
 * people it asked as faces on the other. Each line is a conversation: dashed while Amana waits,
 * mint when the person says yes, faded when they say not now. When the team approves, the line to
 * the client turns mint too and the client shows how many were introduced. Still, never animated.
 *
 * Two layouts from the same data: across when it has room, top to bottom in a narrow column or on a phone.
 */

export type MapPerson = { id: string; name: string; photo: string | null; state: "PENDING" | "YES" | "NO" | "MORE" | "INTRODUCED" };

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const TINTS = ["#9af2cf", "#ffb9ab", "#b4d0ff", "#f2d594", "#cfccff"];
const tintOf = (name: string) => TINTS[Math.floor(hash(name) * TINTS.length)];
const initials = (name: string) => name.split(/\s+/).map((s) => s[0] ?? "").join("").slice(0, 2).toUpperCase();

/** A face: their photo where they have shared one, otherwise their initials lit in their own tint. */
export function Face({ name, photo, size = 56, className }: { name: string; photo: string | null; size?: number; className?: string }) {
  const t = tintOf(name);
  return (
    <span className={cn("face", className)} style={{ width: size, height: size, "--tint": t } as CSSProperties}>
      {photo
        // eslint-disable-next-line @next/next/no-img-element -- a small user photo from our own store; no optimiser needed
        ? <img src={photo} alt="" className="h-full w-full object-cover" draggable={false} />
        : <span className="face-initials" style={{ fontSize: Math.round(size * 0.34) }}>{initials(name)}</span>}
    </span>
  );
}

const BADGE: Record<MapPerson["state"], React.ComponentType<{ className?: string }>> = { PENDING: Clock, YES: Check, NO: X, MORE: HelpCircle, INTRODUCED: Handshake };
const WORD: Record<MapPerson["state"], string> = { PENDING: "Asked", YES: "Said yes", NO: "Not now", MORE: "Has a question", INTRODUCED: "Introduced" };

// Positions, in percent of the stage. Wide: across. Narrow: top to bottom.
const CLIENT = { x: 13, y: 50, xm: 50, ym: 14 };
const CORE = { x: 45, y: 50, xm: 50, ym: 40 };
const spread = (n: number, i: number, lo: number, hi: number) => (n <= 1 ? (lo + hi) / 2 : lo + ((hi - lo) * i) / (n - 1));

export function IntroMap({ client, people, working }: { client: string | null; people: MapPerson[]; working: boolean }) {
  const introduced = people.filter((p) => p.state === "INTRODUCED").length;
  const placed = people.map((p, i) => ({ ...p, x: 78, y: spread(people.length, i, 16, 84), xm: spread(people.length, i, 14, 86), ym: 76 }));
  const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => `M ${a.x} ${a.y} C ${(a.x + b.x) / 2} ${a.y}, ${(a.x + b.x) / 2} ${b.y}, ${b.x} ${b.y}`;
  const curveM = (a: { xm: number; ym: number }, b: { xm: number; ym: number }) => `M ${a.xm} ${a.ym} C ${a.xm} ${(a.ym + b.ym) / 2}, ${b.xm} ${(a.ym + b.ym) / 2}, ${b.xm} ${b.ym}`;
  const node = (q: { x: number; y: number; xm: number; ym: number }) => ({ "--x": `${q.x}%`, "--y": `${q.y}%`, "--xm": `${q.xm}%`, "--ym": `${q.ym}%` }) as CSSProperties;

  return (
    <div className="imap-wrap">
    <div className="imap" role="img" aria-label={`${client ?? "The need"}, Amana, and ${people.length} ${people.length === 1 ? "person" : "people"}: ${people.map((p) => `${p.name}, ${WORD[p.state].toLowerCase()}`).join("; ") || "nobody asked yet"}`} data-intro-map>
      {[false, true].map((narrow) => (
        <svg key={String(narrow)} className={cn("imap-lines", narrow ? "is-narrow" : "is-wide")} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className={cn("imap-line is-need", introduced && "is-done")} d={narrow ? curveM(CLIENT, CORE) : curve(CLIENT, CORE)} vectorEffect="non-scaling-stroke" />
          {placed.map((p) => <path key={p.id} className="imap-line" data-state={p.state} d={narrow ? curveM(CORE, p) : curve(CORE, p)} vectorEffect="non-scaling-stroke" />)}
        </svg>
      ))}

      <div className="imap-node is-client" style={node(CLIENT)}>
        <span className={cn("imap-client", introduced && "is-done")}><Building2 className="h-7 w-7" aria-hidden="true" />{introduced ? <span className="imap-count" aria-hidden="true">{introduced}</span> : null}</span>
        <span className="imap-label">{client ?? "The need"}{introduced ? <span className="imap-state is-done">{introduced} introduced</span> : null}</span>
      </div>

      <div className="imap-node is-core" style={node(CORE)}>
        <span className="imap-core"><AgentMark size={64} /></span>
        <span className="imap-label">{working ? "Amana is looking…" : "Amana"}</span>
      </div>

      {placed.map((p) => {
        const B = BADGE[p.state];
        return (
          <div key={p.id} className="imap-node is-person" data-state={p.state} style={node(p)}>
            <span className="imap-face">
              <Face name={p.name} photo={p.photo} size={58} />
              <span className="imap-badge" aria-hidden="true"><B className="h-3 w-3" /></span>
            </span>
            <span className="imap-label"><span className="block font-semibold">{p.name}</span><span className="imap-state">{WORD[p.state]}</span></span>
          </div>
        );
      })}

      {!people.length && !working ? <p className="imap-empty">Nobody in the network fits yet</p> : null}
    </div>
    </div>
  );
}
