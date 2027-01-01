"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { deleteBot, isNewBotId, nameProblem, NAME_LENGTH, nextDraftName, readBot, saveBot, useSavedBots, type SavedBot } from "../browser/saved-bots.ts";
import { Button } from "../components/button.tsx";
import { BOT_FILE_LIMIT_BYTES, isTooLarge, TOO_LARGE } from "../runner/limits.ts";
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

  function goTo(path: string) {
    const unchanged = kept?.code === code.current && kept.name === name.trim();
    if (!badName && (unchanged || save())) router.push(path);
  }

  function remove() {
    if (!confirm(`Delete ${kept?.name ?? name}? Its code is kept only in this browser.`)) return;
    deleteBot(first.id);
    router.replace(`/bot?id=${crypto.randomUUID()}`);
  }

  return (
    <main className={styles.page}>
      <div className={styles.about}>
        <h1>Write a bot</h1>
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
          {kept && !badName && !problem && (
            <span className={styles.saved}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2.5 8.5L6.5 12.5L13.5 4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Saved
            </span>
          )}
        </div>
        <p id="bot-problem" role="status" className={styles.problem}>
          {badName ?? problem}
        </p>
        <p>It has half a second for each move. A late move ends that game, and the points so far stand.</p>
        <p>Your code stays in this browser.</p>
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
          <Button look="primary" disabled={badName !== undefined} onClick={() => goTo(`/watch/test?bot=${first.id}`)}>
            Test 50 games
          </Button>
          <Button disabled={badName !== undefined} onClick={() => goTo(`/watch?bot=${first.id}`)}>
            Watch it play
          </Button>
        </div>
      </div>
      <section className={styles.editor} aria-label="Code">
        <div className={styles.bar}>
          <code>make_move.py</code>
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
