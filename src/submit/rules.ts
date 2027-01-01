/** What the site and the page that submits a bot agree on. */
export const NAME_LENGTH = { min: 3, max: 24 };
export const SUBMISSIONS_PER_DAY = 5;

export type NameState = "free" | "yours" | "taken" | "unusable";
