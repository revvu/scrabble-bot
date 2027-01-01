/** Returns a number from 0 up to, but not including, 1. */
export type Random = () => number;

/**
 * The same seed gives the same numbers on every machine (cyrb128 into sfc32).
 * The numbers can be predicted, so ranked games need a secret seed.
 */
export function seededRandom(seed: string): Random {
  let a = 1779033703;
  let b = 3144134277;
  let c = 1013904242;
  let d = 2773480762;
  for (let i = 0; i < seed.length; i++) {
    const code = seed.charCodeAt(i);
    a = b ^ Math.imul(a ^ code, 597399067);
    b = c ^ Math.imul(b ^ code, 2869860233);
    c = d ^ Math.imul(c ^ code, 951274213);
    d = a ^ Math.imul(d ^ code, 2716044179);
  }
  const next = () => {
    const sum = (a + b + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + sum) | 0;
    return (sum >>> 0) / 2 ** 32;
  };
  // The first numbers of similar seeds are alike until the state has mixed.
  for (let i = 0; i < 15; i++) next();
  return next;
}
