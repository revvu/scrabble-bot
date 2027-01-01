import { englishDataset, englishRecommendedTransformers, RegExpMatcher } from "obscenity";
import { NAME_LENGTH } from "../submit/rules.ts";

const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

export type BotName = { name: string; /** Two names with the same key are the same name. */ key: string };

/** Everyone sees these names, so letters that only look alike are left out. */
export function readBotName(text: string): BotName | { problem: string } {
  const name = text.trim().replace(/\s+/g, " ");
  if (name.length < NAME_LENGTH.min || name.length > NAME_LENGTH.max) {
    return { problem: `Use ${NAME_LENGTH.min} to ${NAME_LENGTH.max} characters.` };
  }
  if (!/^[A-Za-z0-9 ._'!-]+$/.test(name) || !/[A-Za-z0-9]/.test(name)) {
    return { problem: "Use the letters A to Z, digits, spaces and . - _ ' !" };
  }
  // The filter reads "f.u" as two words.
  if (rude.hasMatch(name) || rude.hasMatch(name.replace(/[._'!-]/g, ""))) return { problem: "Choose another name. Everyone can see this one." };
  return { name, key: name.toLowerCase() };
}
