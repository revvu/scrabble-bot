import type { Metadata } from "next";
import { Suspense } from "react";
import { Header } from "../../components/header.tsx";
import { SAMPLE_BOT } from "../../guide/sample-bot.ts";
import { Watch } from "../../watch/watch.tsx";

export const metadata: Metadata = { title: "Watch" };

export default function WatchPage() {
  return (
    <>
      <Header />
      <h1 className="sr-only">Watch</h1>
      <Suspense>
        <Watch sampleCode={SAMPLE_BOT} />
      </Suspense>
    </>
  );
}
