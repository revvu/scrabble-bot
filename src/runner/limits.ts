export const MOVE_LIMIT_MS = 500;
export const LOAD_LIMIT_MS = 5_000;
export const BOT_FILE_LIMIT_BYTES = 100_000;
export const TOO_LARGE = `A bot file can hold up to ${BOT_FILE_LIMIT_BYTES / 1000} KB.`;

export function isTooLarge(code: string): boolean {
  return new TextEncoder().encode(code).length > BOT_FILE_LIMIT_BYTES;
}
