import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
process.env.AUTH_SECRET ??= "test-secret-test-secret-test-secret-1234";
const { signAskLink, readAskLink } = await import("./ask-link");

describe("answer links", () => {
  it("round-trips an ask id and reveals nothing in the link", () => {
    const id = "cmabc123def456ghi789";
    const link = signAskLink(id);
    expect(readAskLink(link)).toBe(id);
    expect(link).not.toContain(id);
  });
  it("refuses forged, edited, truncated and oversized links", () => {
    const link = signAskLink("cmabc123def456ghi789");
    expect(readAskLink("not-a-real-link")).toBeNull();
    expect(readAskLink(link.slice(0, -3) + "abc")).toBeNull();
    expect(readAskLink(link.slice(0, 20))).toBeNull();
    expect(readAskLink("a".repeat(500))).toBeNull();
    expect(readAskLink("<script>")).toBeNull();
    expect(readAskLink(null)).toBeNull();
  });
});
