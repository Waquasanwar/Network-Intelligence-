/**
 * The private link a person gets when Amana asks whether they may be put forward. Opening it
 * needs no sign-in, so the link itself is the proof: an encrypted, authenticated claim (the same
 * sealing as invitation links) that names one ask and nothing else. It cannot be forged or edited
 * and reveals nothing to whoever it is forwarded to. Whether the ask is still open is decided
 * against the database when it is used.
 */
import "server-only";
import { seal, unseal } from "@/lib/secrets";

const PURPOSE = "agent-ask-link";
const ID = /^[a-z0-9_-]{8,40}$/i;

export function signAskLink(askId: string): string {
  return seal(PURPOSE, `a:${askId}`).slice("enc:v1:".length);
}

/** The ask id a link names, or null for anything forged, edited, truncated or not ours. */
export function readAskLink(raw: string | undefined | null): string | null {
  if (!raw || raw.length > 400 || !/^[A-Za-z0-9_.-]+$/.test(raw)) return null;
  const payload = unseal(PURPOSE, "enc:v1:" + raw);
  if (!payload) return null;
  const [k, id, extra] = payload.split(":");
  return k === "a" && extra === undefined && id && ID.test(id) ? id : null;
}
