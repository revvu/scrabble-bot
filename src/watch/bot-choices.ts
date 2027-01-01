import type { SavedBot } from "../browser/saved-bots.ts";

export type WatchableBot = Pick<SavedBot, "id" | "name" | "code" | "testAverage"> & { own: boolean };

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
