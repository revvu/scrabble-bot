import type { Metadata } from "next";
import { Suspense } from "react";
import { Header } from "../../components/header.tsx";
import { Judging } from "../../submit/judging.tsx";

export const metadata: Metadata = { title: "Judging" };

export default function JudgingPage() {
  return (
    <>
      <Header />
      <Suspense>
        <Judging />
      </Suspense>
    </>
  );
}
