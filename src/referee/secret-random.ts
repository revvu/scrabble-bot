import { createHmac } from "node:crypto";
import type { Random } from "../engine/random.ts";

/**
 * Random numbers for one judged game. The letters a bot has seen say nothing about the letters to
 * come, and the same key and game number repeat them, for whoever knows the key.
 */
export function secretRandom(key: string, gameNumber: number): Random {
  let count = 0;
  return () => {
    const digest = createHmac("sha256", key).update(`${gameNumber}/${count++}`).digest();
    return digest.readUIntBE(0, 6) / 2 ** 48;
  };
}
