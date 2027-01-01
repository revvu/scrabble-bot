import type { SavedBot } from "../browser/saved-bots.ts";
import type { Ranking } from "../browser/site.ts";
import type { Choice, ChoiceGroup } from "./bot-select.tsx";

export type WatchableBot = Pick<SavedBot, "id" | "name" | "code" | "testAverage"> & { own: boolean };

/** Chosen in the list, this opens the editor with a new bot. */
export const NEW_BOT = "new-bot";

/** In the address, this stands for a person playing instead of a bot. */
export const YOURSELF = "yourself";

export function sampleBot(code: string): WatchableBot {
  return { id: "first-word", name: "First Word", code, own: false };
}

/**
 * The bot in the address, or undefined when this browser does not have it. An address without one
 * gives the bot that was changed last, or the sample bot.
 */
export function chooseBot(id: string | null, saved: readonly SavedBot[], sample: WatchableBot): WatchableBot | undefined {
  if (id === sample.id) return sample;
  const bot = id === null ? saved[0] : saved.find((each) => each.id === id);
  if (bot) return { ...bot, own: true };
  return id === null ? sample : undefined;
}

type List = {
  saved: readonly SavedBot[];
  ranking: Ranking | undefined;
  sample: WatchableBot;
  selected: { bot: string } | { ranked: string };
  /** The list holds only the best bots, and the selected one can be further down. */
  selectedName: string | undefined;
};

const botPath = (id: string) => `/watch?bot=${id}`;
const rankedPath = (id: string) => `/watch?ranked=${id}`;

/** Who can play. Each choice but NEW_BOT is the page it opens. */
export function listChoices({ saved, ranking, sample, selected, selectedName }: List): {
  groups: ChoiceGroup[];
  selected: string;
} {
  const key = (name: string) => name.trim().toLowerCase();
  const scores = new Map(ranking?.yours.map(({ name, average }) => [key(name), average.toFixed(1)]));
  const own = saved.map(({ id, name }) => ({
    id: botPath(id),
    name,
    value: ranking && (scores.get(key(name)) ?? "Not entered"),
  }));

  const selectedPath = "ranked" in selected ? rankedPath(selected.ranked) : botPath(selected.bot);
  const written = new Set(saved.map(({ name }) => key(name)));
  const ranked: Choice[] = (ranking?.bots ?? [])
    // A bot that can play here is already among the person's own.
    .filter(({ id, name, yours }) => rankedPath(id) === selectedPath || !yours || !written.has(key(name)))
    .map(({ id, name, average }) => ({ id: rankedPath(id), name, value: average.toFixed(1) }));
  if ("ranked" in selected && !ranked.some(({ id }) => id === selectedPath)) {
    ranked.push({ id: selectedPath, name: selectedName ?? "" });
  }

  return {
    selected: selectedPath,
    groups: [
      { choices: [{ id: botPath(YOURSELF), name: "Play it yourself" }] },
      { name: "Your bots", choices: [...own, { id: NEW_BOT, name: "Write a bot" }] },
      ...(ranked.length > 0 ? [{ name: "Leaderboard", choices: ranked }] : []),
      { name: "Sample bot", choices: [{ id: botPath(sample.id), name: sample.name }] },
    ],
  };
}
