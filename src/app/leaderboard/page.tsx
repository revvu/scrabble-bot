import type { Metadata } from "next";
import { Header } from "../../components/header.tsx";
import { Leaderboard } from "../../leaderboard/leaderboard.tsx";
import { currentPerson } from "../../server/cookie.ts";
import { database } from "../../server/database.ts";
import { readBestBoards, readLeaderboard } from "../../server/results.ts";

export const metadata: Metadata = { title: "Leaderboard" };
export const dynamic = "force-dynamic";

const PAGE = 10;
const MOST = 1_000;

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const asked = Number((await searchParams).show);
  const shown = Number.isInteger(asked) ? Math.min(MOST, Math.max(PAGE, asked)) : PAGE;
  const connected = database();
  const ranked = connected && (await readLeaderboard(connected, await currentPerson(connected), shown));
  const boards = ranked ? await readBestBoards(connected, ranked.bots.map(({ id }) => id)) : {};
  const next = ranked?.more && shown < MOST ? shown + PAGE : undefined;
  return (
    <>
      <Header />
      <Leaderboard bots={ranked?.bots} boards={boards} next={next} />
    </>
  );
}
