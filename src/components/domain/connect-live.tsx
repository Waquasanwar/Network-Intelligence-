"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy } from "lucide-react";

/** While Amana is working or waiting for answers, the page refreshes itself so each step appears as it happens. */
export function RunLive({ active, every = 2000 }: { active: boolean; every?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, every);
    return () => window.clearInterval(t);
  }, [active, every, router]);
  return null;
}

/** A person's private answer link, to send however suits them (email, message), with a copy button. */
export function CopyLink({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    const done = () => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done).catch(() => {});
  };
  return (
    <div className="flex min-w-0 items-center gap-2">
      <input readOnly value={url} aria-label={label} className="h-9 min-w-0 flex-1 rounded-[10px] border border-line bg-surface-muted px-3 text-[12.5px] text-ink-muted" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" onClick={copy} className="inline-flex h-9 flex-none items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[12.5px] font-semibold text-ink hover:border-line-strong">
        {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}{copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
