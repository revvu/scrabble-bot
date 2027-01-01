"use client";

import { useSyncExternalStore } from "react";
import { NAME_LENGTH } from "../submit/rules.ts";

export type SavedBot = {
  id: string;
  name: string;
  code: string;
  changedAt: number;
  /** The average of its last finished test of 50 games. A change to the code clears it. */
  testAverage?: number;
};

const KEY = "scrabble-bot.bots";
export { NAME_LENGTH };

/** A new bot gets its id from crypto.randomUUID(). Others, such as the sample bot's, are not for saving. */
export function isNewBotId(id: string): boolean {
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
}

const NONE: readonly SavedBot[] = [];
const listeners = new Set<() => void>();
let lastText: string | null = null;
let lastBots = NONE;

function isSavedBot(value: unknown): value is SavedBot {
  const bot = value as SavedBot | null;
  return (
    typeof bot?.id === "string" &&
    typeof bot.name === "string" &&
    typeof bot.code === "string" &&
    typeof bot.changedAt === "number"
  );
}

/** React compares what this returns by identity, so unchanged text gives the same list. */
function readBots(): readonly SavedBot[] {
  let text: string | null = null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    return lastBots;
  }
  if (text === lastText) return lastBots;
  lastText = text;
  try {
    const parsed: unknown = JSON.parse(text ?? "[]");
    lastBots = Array.isArray(parsed) ? parsed.filter(isSavedBot) : NONE;
  } catch {
    lastBots = NONE;
  }
  return lastBots;
}

/** Returns false when the browser refuses to keep it, such as when its storage is full. */
function writeBots(bots: readonly SavedBot[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(bots));
  } catch {
    return false;
  }
  listeners.forEach((listener) => listener());
  return true;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab's changes arrive as this event.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The bots kept in this browser, or undefined while the page is still static. */
export function useSavedBots(): readonly SavedBot[] | undefined {
  return useSyncExternalStore<readonly SavedBot[] | undefined>(subscribe, readBots, () => undefined);
}

/** The bot as it is stored now, which another tab may just have changed. */
export function readBot(id: string): SavedBot | undefined {
  return readBots().find((bot) => bot.id === id);
}

export function saveBot(bot: SavedBot): boolean {
  const others = readBots().filter(({ id }) => id !== bot.id);
  return writeBots([bot, ...others]);
}

export function deleteBot(id: string): boolean {
  return writeBots(readBots().filter((bot) => bot.id !== id));
}

/** Kept only while the code is still the code that was tested. */
export function keepTestAverage(id: string, code: string, testAverage: number): void {
  writeBots(
    readBots().map((bot) => (bot.id === id && bot.code === code ? { ...bot, testAverage } : bot)),
  );
}

export function nameProblem(name: string, id: string, bots: readonly SavedBot[]): string | undefined {
  const { length } = name.trim();
  if (length < NAME_LENGTH.min || length > NAME_LENGTH.max) {
    return `Use ${NAME_LENGTH.min} to ${NAME_LENGTH.max} characters.`;
  }
  const same = (other: string) => other.trim().toLowerCase() === name.trim().toLowerCase();
  return bots.some((bot) => bot.id !== id && same(bot.name)) ? "You already use this name." : undefined;
}

export function nextDraftName(bots: readonly SavedBot[]): string {
  let number = 1;
  while (nameProblem(`Draft ${number}`, "", bots) !== undefined) number++;
  return `Draft ${number}`;
}
