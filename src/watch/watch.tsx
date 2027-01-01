"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useSavedBots } from "../browser/saved-bots.ts";
import { useRanking } from "../browser/site.ts";
import { ButtonLink } from "../components/button.tsx";
import { WatchedGame } from "../table/bot-game.ts";
import { HumanTable } from "../table/human-table.tsx";
import { livePlayer } from "../table/player.ts";
import { chooseBot, listChoices, NEW_BOT, sampleBot, YOURSELF, type WatchableBot } from "./bot-choices.ts";
import { BotSelect } from "./bot-select.tsx";
import { MissingBot } from "./missing-bot.tsx";
import { WatchRanked } from "./watch-ranked.tsx";
import { WatchedGameView } from "./watched-game-view.tsx";
import styles from "./watch.module.css";

export function Watch({ sampleCode }: { sampleCode: string }) {
  const saved = useSavedBots();
  const ranking = useRanking();
  const router = useRouter();
  const parameters = useSearchParams();
  if (!saved) return null;

  const sample = sampleBot(sampleCode);
  const ranked = parameters.get("ranked");
  const id = parameters.get("bot");
  const yourself = id === YOURSELF;
  const bot = yourself || ranked !== null ? undefined : chooseBot(id, saved, sample);
  if (ranked === null && !yourself && !bot) return <MissingBot />;

  const selected = ranked !== null ? { ranked } : { bot: bot?.id ?? YOURSELF };
  const select = (name?: string) => (
    <BotSelect
      {...listChoices({ saved, ranking, sample, selected, selectedName: name })}
      onSelect={(choice) => {
        if (choice === NEW_BOT) router.push(`/bot?id=${crypto.randomUUID()}`);
        else router.replace(choice);
      }}
    />
  );
  if (ranked !== null) return <WatchRanked key={ranked} id={ranked} select={select} />;
  return bot ? <WatchBot key={bot.id} bot={bot} select={select()} /> : <HumanTable panel={select()} />;
}

function WatchBot({ bot, select }: { bot: WatchableBot; select: ReactNode }) {
  const [watched] = useState(() => new WatchedGame(() => livePlayer(bot.code)));
  useEffect(() => {
    void watched.start();
    return () => watched.stop();
  }, [watched]);
  return (
    <WatchedGameView
      watched={watched}
      select={select}
      next={{ name: "New game", start: () => void watched.start() }}
      starting="Starting Python"
      button={
        <ButtonLink className={styles.test} href={`/watch/test?bot=${bot.id}`}>
          Test 50 games
        </ButtonLink>
      }
    >
      {bot.own && (
        <ButtonLink look="plain" href={`/bot?id=${bot.id}`}>
          Edit code
        </ButtonLink>
      )}
    </WatchedGameView>
  );
}
