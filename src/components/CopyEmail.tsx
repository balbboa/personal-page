"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import type { Content } from "@/content/types";
import { LINKS } from "@/lib/links";

const noSubscription = () => () => {};

/** For those without a mail app. Out of sight where the browser cannot copy, or without JavaScript. */
export function CopyEmail({ copy }: { copy: Content["contact"] }) {
  const [result, setResult] = useState("");
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const able = useSyncExternalStore(noSubscription, () => !!navigator.clipboard, () => false);

  async function copyAddress() {
    // Emptied first, so that screen readers say the same words again.
    setResult("");
    try {
      await navigator.clipboard.writeText(LINKS.email);
      clearTimeout(leaving.current);
      setResult(copy.copied);
      leaving.current = setTimeout(() => setResult(""), 4000);
    } catch {
      clearTimeout(leaving.current);
      setResult(copy.copyFailed);
    }
  }

  return (
    <p data-copy className={`mt-3 flex flex-wrap items-center gap-x-4 ${able ? "" : "invisible"}`}>
      <button type="button" onClick={copyAddress} className="min-h-11 cursor-pointer rounded-full light-pill px-5 font-bold">
        {copy.copy}
      </button>
      <span role="status" className="font-semibold">{result}</span>
    </p>
  );
}
