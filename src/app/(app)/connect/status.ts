import type { AgentRunStatus, AgentAskStatus } from "@prisma/client";
import type { Tone } from "@/lib/labels";

export const RUN_STATUS: Record<AgentRunStatus, { label: string; tone: Tone }> = {
  WORKING: { label: "Looking", tone: "navy" },
  ASKING: { label: "Waiting for answers", tone: "amber" },
  SHORTLIST: { label: "Needs your approval", tone: "teal" },
  INTRODUCED: { label: "Introduced", tone: "teal" },
  CLOSED: { label: "Closed", tone: "neutral" },
  FAILED: { label: "Stopped", tone: "risk" },
};

export const ASK_STATUS: Record<AgentAskStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "Not answered yet", tone: "neutral" },
  YES: { label: "Said yes", tone: "teal" },
  NO: { label: "Not now", tone: "neutral" },
  MORE: { label: "Wants to know more", tone: "amber" },
};
