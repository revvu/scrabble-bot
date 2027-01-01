"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { deleteBot, isNewBotId, nameProblem, NAME_LENGTH, nextDraftName, readBot, saveBot, useSavedBots, type SavedBot } from "../browser/saved-bots.ts";
import { useNameAnswer } from "../browser/site.ts";
import { Button } from "../components/button.tsx";
import { BOT_FILE_LIMIT_BYTES, isTooLarge, TOO_LARGE } from "../runner/limits.ts";
import { SubmitButton } from "../submit/submit-button.tsx";
import { CodeEditor } from "./code-editor.tsx";
import styles from "./editor.module.css";

const CHANGED_ELSEWHERE =
  "This bot was changed in another tab. Copy this code if you want to keep it, then reload the page.";

export function BotEditor({ sampleCode, children }: { sampleCode: string; children: ReactNode }) {
  const saved = useSavedBots();
  const [newId] = useState(() => crypto.randomUUID());
  const asked = useSearchParams().get("id");
  if (!saved) return null;
  const wanted = asked !== null && !isNewBotId(asked) ? newId : asked;
  const bot = wanted ? saved.find(({ id }) => id === wanted) : saved[0];
  const draft = { id: wanted ?? newId, name: nextDraftName(saved), code: sampleCode, changedAt: 0 };
  const shown = bot ?? draft;
  return <Editor key={shown.id} first={shown} saved={saved} returns={children} />;
}

function Editor({ first, saved, returns }: { first: SavedBot; saved: readonly SavedBot[]; returns: ReactNode }) {
  const router = useRouter();
  const [name, setName] = useState(first.name);
  const [opened, setOpened] = useState({ code: first.code, count: 0 });
  const [problem, setProblem] = useState<string>();
  const code = useRef(first.code);
  const fileInput = useRef<HTMLInputElement>(null);

  const badName = nameProblem(name, first.id, saved);
  const answer = useNameAnswer(badName === undefined ? name.trim() : undefined);
  const kept = saved.find(({ id }) => id === first.id);
  /** What this page last read or saved. Anything else in storage came from another tab. */
  const known = useRef(kept);
  const changedElsewhere = (stored: SavedBot | undefined) =>
    stored !== undefined && (stored.code !== known.current?.code || stored.name !== known.current.name);

  useEffect(() => {
    if (changedElsewhere(kept)) setProblem(CHANGED_ELSEWHERE);
  }, [kept]);

  /** A name that cannot be used is not kept. The code is, under the last good name. */
  function save(nextName = name): boolean {
    if (isTooLarge(code.current)) {
      setProblem(TOO_LARGE);
      return false;
    }
    const previous = readBot(first.id);
    if (changedElsewhere(previous)) {
      setProblem(CHANGED_ELSEWHERE);
      return false;
    }
    const bot: SavedBot = {
      id: first.id,
      name: nameProblem(nextName, first.id, saved) ? (previous ?? first).name : nextName.trim(),
      code: code.current,
      changedAt: Date.now(),
      testAverage: previous?.code === code.current ? previous.testAverage : undefined,
    };
    const fits = saveBot(bot);
    if (fits) known.current = bot;
    setProblem(fits ? undefined : "This browser could not save the bot. Its storage may be full.");
    return fits;
  }

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Otherwise choosing the same file again would not count as a change.
    event.target.value = "";
    if (!file) return;
    if (file.size > BOT_FILE_LIMIT_BYTES) return setProblem(TOO_LARGE);
    code.current = await file.text();
    setOpened(({ count }) => ({ code: code.current, count: count + 1 }));
    save();
  }

  /** Whether what the page shows is also what is saved. */
  function keep(): boolean {
    const unchanged = kept?.code === code.current && kept.name === name.trim();
    return !badName && (unchanged || save());
  }

  function goTo(path: string) {
    if (keep()) router.push(path);
  }

  function remove() {
    if (!confirm(`Delete ${kept?.name ?? name} from this browser? A version you submitted stays on this site.`)) return;
    deleteBot(first.id);
    router.replace(`/bot?id=${crypto.randomUUID()}`);
  }

  return (
    <main className={styles.page}>
      <div className={styles.about}>
        <h1>Submit a bot</h1>
        <p>
          Write one function, make_move. It gets the board, your rack, the letters left in the bag and the words
          you have left.
        </p>
        <label className={styles.label} htmlFor="bot-name">
          Bot name
        </label>
        <div className={styles.name}>
          <input
            id="bot-name"
            value={name}
            maxLength={NAME_LENGTH.max}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={badName !== undefined}
            aria-describedby="bot-problem"
            onChange={({ target }) => {
              setName(target.value);
              save(target.value);
            }}
          />
          {(answer?.state === "free" || answer?.state === "yours") && (
            <span className={styles.good}>
              <Check />
              {answer.state === "free" ? "Not taken" : "Yours"}
            </span>
          )}
        </div>
        <p id="bot-problem" role="status" className={styles.problem}>
          {badName ?? problem ?? answer?.problem}
        </p>
        <div className={styles.terms}>
          <p>It plays ten games of seven words. Its average is its score.</p>
          <p>It has half a second for each move. A late move ends that game, and the points so far stand.</p>
          <p>Your code stays private. Anyone can watch the bot play.</p>
          <p>Only this browser can change the bot, and only whoever runs this site could read its code.</p>
        </div>
        {saved.length > 1 && (
          <nav className={styles.bots} aria-labelledby="your-bots">
            <h2 id="your-bots">Your bots</h2>
            <ul>
              {saved.map((bot) => (
                <li key={bot.id}>
                  <Link href={`/bot?id=${bot.id}`} aria-current={bot.id === first.id ? "page" : undefined}>
                    <span>{bot.name}</span>
                    <span>{bot.testAverage?.toFixed(1) ?? "Not tested"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className={styles.actions}>
          <SubmitButton
            disabled={badName !== undefined || answer?.problem !== undefined}
            takeBot={() => (keep() ? { name: name.trim(), code: code.current } : undefined)}
          />
          <Button disabled={badName !== undefined} onClick={() => goTo(`/watch/test?bot=${first.id}`)}>
            Test it on this computer first
          </Button>
        </div>
      </div>
      <section className={styles.editor} aria-label="Code">
        <div className={styles.bar}>
          <span className={styles.file}>
            <code>make_move.py</code>
            {kept && !badName && !problem && (
              <span className={styles.good}>
                <Check />
                Saved
              </span>
            )}
          </span>
          <span className={styles.tools}>
            <Button look="plain" disabled={badName !== undefined} onClick={() => goTo(`/watch?bot=${first.id}`)}>
              Watch it play
            </Button>
            {kept && (
              <>
                <Button look="plain" onClick={remove}>
                  Delete
                </Button>
                <Button look="plain" onClick={() => router.push(`/bot?id=${crypto.randomUUID()}`)}>
                  New bot
                </Button>
              </>
            )}
            <Button look="plain" onClick={() => fileInput.current?.click()}>
              Open a file
            </Button>
          </span>
          <input ref={fileInput} type="file" accept=".py,text/x-python" hidden onChange={openFile} />
        </div>
        <div className={styles.code}>
          <CodeEditor
            key={opened.count}
            initialCode={opened.code}
            onChange={(next) => {
              code.current = next;
              save();
            }}
          />
        </div>
      </section>
      <section className={styles.returns}>{returns}</section>
    </main>
  );
}

function Check() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12.5L10 17.5L19 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
