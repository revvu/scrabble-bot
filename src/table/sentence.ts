/** The engine's and the runner's reasons are written to follow other words. */
export function asSentence(reason: string): string {
  const isCode = reason.startsWith("make_move");
  return `${isCode ? reason : reason[0]!.toUpperCase() + reason.slice(1)}.`;
}
