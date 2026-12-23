"use client";

import { useState, useSyncExternalStore } from "react";
import type { Content } from "@/content/types";
import { LINKS } from "@/lib/links";

const noSubscription = () => () => {};

/** For those without a mail app. Out of sight where the browser cannot copy, or without JavaScript. */
export function CopyEmail({ copy }: { copy: Content["contact"] }) {
  const [result, setResult] = useState("");
  const able = useSyncExternalStore(noSubscription, () => !!navigator.clipboard, () => false);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(LINKS.email);
      setResult(copy.copied);
    } catch {
      setResult(copy.copyFailed);
    }
  }

  return (
    <p className={`mt-3 flex flex-wrap items-center gap-x-4 ${able ? "" : "invisible"}`}>
      <button type="button" onClick={copyAddress} className="min-h-11 cursor-pointer rounded-full bg-foam px-5 font-bold hover:bg-mist">
        {copy.copy}
      </button>
      <span role="status" className="font-semibold">{result}</span>
    </p>
  );
}
