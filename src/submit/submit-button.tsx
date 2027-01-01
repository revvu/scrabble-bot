"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ask } from "../browser/site.ts";
import { Button } from "../components/button.tsx";
import { asSentence } from "../table/sentence.ts";
import { quickCheck } from "./quick-check.ts";
import styles from "./submit-button.module.css";

type Step = "ready" | "checking" | "sending";

type SubmitButtonProps = {
  disabled: boolean;
  /** Saves the bot and returns it, or undefined when it cannot be saved. */
  takeBot: () => { name: string; code: string } | undefined;
};

const NAMES: Record<Step, string> = {
  ready: "Submit to the leaderboard",
  checking: "Playing a quick game first",
  sending: "Submitting",
};

/** Plays one game in the browser, and sends the bot to be judged if that went well. */
export function SubmitButton({ disabled, takeBot }: SubmitButtonProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("ready");
  const [problem, setProblem] = useState<string>();
  /** The code whose quick game went wrong. The same code can be sent anyway. */
  const [doubted, setDoubted] = useState<{ code: string; ending: string }>();
  const stopping = useRef(new AbortController());

  useEffect(() => {
    const controller = (stopping.current = new AbortController());
    return () => controller.abort();
  }, []);

  async function submit() {
    const bot = takeBot();
    if (!bot) return;
    const { signal } = stopping.current;
    setProblem(undefined);
    try {
      if (doubted?.code !== bot.code) {
        setStep("checking");
        const ending = await quickCheck(bot.code, signal);
        if (signal.aborted) return;
        setDoubted(ending === undefined ? undefined : { code: bot.code, ending });
        if (ending !== undefined) return setStep("ready");
      }
      setStep("sending");
      const { id } = await ask<{ id: string }>("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bot),
      });
      if (!signal.aborted) router.push(`/judging?id=${id}`);
    } catch (error) {
      if (signal.aborted) return;
      setProblem((error as Error).message);
      setStep("ready");
    }
  }

  const [reason, ...trace] = doubted?.ending.split("\n") ?? [];
  return (
    <div className={styles.submit}>
      <div role="status">
        {reason && step === "ready" && (
          <div className={styles.doubt}>
            <p className={styles.problem}>It stopped early in a quick game here.</p>
            <p>{asSentence(reason)}</p>
            {trace.length > 0 && <pre>{trace.join("\n")}</pre>}
            <p>Change the code, or submit it as it is.</p>
          </div>
        )}
        {problem && <p className={styles.problem}>{problem}</p>}
      </div>
      <Button look="primary" disabled={disabled || step !== "ready"} onClick={() => void submit()}>
        {reason && step === "ready" ? "Submit it anyway" : NAMES[step]}
      </Button>
    </div>
  );
}
