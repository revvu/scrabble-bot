"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useSavedBots, type SavedBot } from "../browser/saved-bots.ts";
import { Button, ButtonLink } from "../components/button.tsx";
import { ScoreSheet } from "../components/score-sheet.tsx";
import { SPEEDS, WatchedGame } from "../table/bot-game.ts";
import { HumanTable } from "../table/human-table.tsx";
import { asSentence } from "../table/sentence.ts";
import { useStore } from "../table/store.ts";
import { TableView } from "../table/table-view.tsx";
import { chooseBot, sampleBot, YOURSELF, type WatchableBot } from "./bot-choices.ts";
import { BotSelect, type ChoiceGroup } from "./bot-select.tsx";
import { MissingBot } from "./missing-bot.tsx";
import styles from "./watch.module.css";

const NEW_BOT = "new-bot";

export function Watch({ sampleCode }: { sampleCode: string }) {
  const saved = useSavedBots();
  const router = useRouter();
  const id = useSearchParams().get("bot");
  if (!saved) return null;

  const yourself = id === YOURSELF;
  const bot = yourself ? undefined : chooseBot(id, saved, sampleBot(sampleCode));
  if (!yourself && !bot) return <MissingBot />;
  const select = (
    <BotSelect
      groups={choiceGroups(saved, sampleBot(sampleCode))}
      selected={bot?.id ?? YOURSELF}
      onSelect={(next) => {
        if (next === NEW_BOT) router.push(`/bot?id=${crypto.randomUUID()}`);
        else router.replace(`/watch?bot=${next}`);
      }}
    />
  );
  return bot ? <WatchBot key={bot.id} bot={bot} select={select} /> : <HumanTable panel={select} />;
}

function choiceGroups(saved: readonly SavedBot[], sample: WatchableBot): ChoiceGroup[] {
  const own = saved.map(({ id, name, testAverage }) => ({
    id,
    name,
    value: testAverage?.toFixed(1) ?? "Not tested",
  }));
  return [
    { choices: [{ id: YOURSELF, name: "Play it yourself" }] },
    { name: "Your bots", choices: [...own, { id: NEW_BOT, name: "Write a bot" }] },
    { name: "Sample bot", choices: [{ id: sample.id, name: sample.name }] },
  ];
}

function WatchBot({ bot, select }: { bot: WatchableBot; select: ReactNode }) {
  const [watched] = useState(() => new WatchedGame(bot.code));
  const { game, phase, paused, speed, endedEarly } = useStore(watched);

  useEffect(() => {
    void watched.start();
    return () => watched.stop();
  }, [watched]);

  const [reason, ...trace] = endedEarly?.split("\n") ?? [];
  return (
    <TableView
      table={watched.table}
      short
      below={
        <>
          {phase === "over" ? (
            <Button look="primary" className={styles.pause} onClick={() => void watched.start()}>
              New game
            </Button>
          ) : (
            <Button look="primary" className={styles.pause} onClick={() => watched.setPaused(!paused)}>
              <Icon path={paused ? "M3 1.5V12.5L12 7Z" : "M3 1.5H5.5V12.5H3Z M8.5 1.5H11V12.5H8.5Z"} />
              {paused ? "Play" : "Pause"}
            </Button>
          )}
          <Button className={styles.next} disabled={phase !== "playing"} onClick={() => watched.nextWord()}>
            <Icon path="M2 1.5V12.5L9.5 7Z M10.3 1.5H12.3V12.5H10.3Z" />
            Next word
          </Button>
          <ButtonLink className={styles.test} href={`/watch/test?bot=${bot.id}`}>Test 50 games</ButtonLink>
          <fieldset className={styles.speeds}>
            <legend>Speed</legend>
            {SPEEDS.map((each) => (
              <label key={each}>
                <input
                  type="radio"
                  name="speed"
                  className="sr-only"
                  checked={speed === each}
                  onChange={() => watched.setSpeed(each)}
                />
                {each}×
              </label>
            ))}
          </fieldset>
        </>
      }
      panel={
        <>
          {select}
          <div role="status" className={styles.status}>
            {phase === "starting" && <p>Starting Python</p>}
            {reason && (
              <>
                <p className={styles.problem}>The game ended early.</p>
                <p>{asSentence(reason)}</p>
              </>
            )}
            {bot.own && (
              <ButtonLink look="plain" href={`/bot?id=${bot.id}`}>
                Edit code
              </ButtonLink>
            )}
          </div>
        </>
      }
      score={<ScoreSheet game={game} />}
      after={trace.length > 0 && <pre className={styles.trace}>{trace.join("\n")}</pre>}
    />
  );
}

function Icon({ path }: { path: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d={path} fill="currentColor" />
    </svg>
  );
}
