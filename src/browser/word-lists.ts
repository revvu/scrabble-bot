import { createDictionary, type Dictionary } from "../engine/dictionary.ts";

let loading: Promise<Dictionary> | undefined;

async function load(): Promise<Dictionary> {
  const lists = await Promise.all(
    ["enable.txt", "additions.txt"].map(async (name) => {
      const response = await fetch(`/runtime/${name}`);
      if (!response.ok) throw new Error("The word list could not be downloaded.");
      return response.text();
    }),
  );
  return createDictionary(...lists);
}

/** Downloads the word list once per visit. A failed download is tried again the next time. */
export function loadDictionary(): Promise<Dictionary> {
  loading ??= load().catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}
