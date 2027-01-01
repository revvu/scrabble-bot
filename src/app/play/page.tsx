import type { Metadata } from "next";
import { Header } from "../../components/header.tsx";
import { HumanTable } from "../../table/human-table.tsx";

export const metadata: Metadata = { title: "Play" };

export default function PlayPage() {
  return (
    <>
      <Header />
      <h1 className="sr-only">Play</h1>
      <HumanTable />
    </>
  );
}
