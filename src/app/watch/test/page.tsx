import type { Metadata } from "next";
import { Suspense } from "react";
import { Header } from "../../../components/header.tsx";
import { SAMPLE_BOT } from "../../../guide/sample-bot.ts";
import { TestBot } from "../../../watch/test-bot.tsx";

export const metadata: Metadata = { title: "Test a bot" };

export default function TestPage() {
  return (
    <>
      <Header />
      <Suspense>
        <TestBot sampleCode={SAMPLE_BOT} />
      </Suspense>
    </>
  );
}
