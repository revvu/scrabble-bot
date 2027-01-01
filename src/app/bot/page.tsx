import type { Metadata } from "next";
import { Suspense } from "react";
import { Board } from "../../components/board.tsx";
import { Header } from "../../components/header.tsx";
import { BotEditor } from "../../editor/editor.tsx";
import { boardAfter, CAT, moveAsPython, newSquares } from "../../guide/examples.ts";
import { SAMPLE_BOT } from "../../guide/sample-bot.ts";

export const metadata: Metadata = { title: "Submit a bot" };

export default function BotPage() {
  return (
    <>
      <Header />
      <Suspense>
        <BotEditor sampleCode={SAMPLE_BOT}>
          <div>
            <h2>What it returns</h2>
            <p>Each letter, and the square it goes on.</p>
            <pre>{moveAsPython(CAT.move)}</pre>
            <p>To swap a tile, send it to (&quot;A&quot;, -1). A swap uses one of your seven words.</p>
          </div>
          <Board
            letters={boardAfter(CAT)}
            fresh={newSquares(CAT)}
            area={{ columns: [5, 11], rows: [6, 8] }}
            pitch={56}
            label="CAT on the board"
          />
        </BotEditor>
      </Suspense>
    </>
  );
}
