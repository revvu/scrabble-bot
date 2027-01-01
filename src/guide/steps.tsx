import type { ReactNode } from "react";
import { BONUS_COLORS } from "../components/bonus-colors.ts";
import type { Bonus } from "../engine/board.ts";
import { CAT, moveAsPython, QUIZ, SIZE_AND_CATS, SQUAD, type Example } from "./examples.ts";
import styles from "./guide.module.css";

export type Step = {
  slug: string;
  title: string;
  /** What the board shows. Without it, the step shows the sample bot's code. */
  example?: Example;
  text: ReactNode;
};

function Sum({ title, lines }: { title: string; lines: readonly (readonly [string, string])[] }) {
  return (
    <section className={styles.sum}>
      <h2>{title}</h2>
      <dl>
        {lines.map(([name, sum]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{sum}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Facts({ facts }: { facts: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className={styles.facts}>
      {facts.map(([name, fact]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{fact}</dd>
        </div>
      ))}
    </dl>
  );
}

const SQUARES: readonly (readonly [Bonus, string])[] = [
  ["double letter", "Doubles the letter"],
  ["triple letter", "Triples the letter"],
  ["double word", "Doubles the word"],
  ["triple word", "Triples the word"],
];

export const STEPS: readonly Step[] = [
  {
    slug: "seven-words",
    title: "Seven words",
    example: { before: {}, rack: [], move: [] },
    text: (
      <>
        <p>You play alone. Make the most points you can with seven words.</p>
        <p>You hold seven tiles. After each word, new tiles come out of the bag at random to fill your rack.</p>
        <p>
          The curve shows how many of each letter are still in the bag. Point at a letter to see its number. The
          blanks are at the right end.
        </p>
        <p>There is no time limit when you play yourself.</p>
      </>
    ),
  },
  {
    slug: "placing-tiles",
    title: "Placing tiles",
    example: SIZE_AND_CATS,
    text: (
      <>
        <p>Drag a tile to a square, or click the tile and then the square. Click it again to take it back.</p>
        <p>The first word covers the center square. Every later word touches one that is already there.</p>
        <p>Tiles go in one line, across or down. Every word they make has to be in the dictionary, and each one scores.</p>
        <Sum
          title="SIZE, going down from K8"
          lines={[
            ["SIZE, with E on a double word", "13 × 2 = 26"],
            ["CATS, now that S is there", "3 + 1 + 1 + 1 = 6"],
            ["Points for the move", "32"],
          ]}
        />
      </>
    ),
  },
  {
    slug: "colored-squares",
    title: "Colored squares",
    example: SQUAD,
    text: (
      <>
        <p>A colored square counts only in the move that covers it, for every word that the move makes through it.</p>
        <ul className={styles.squares}>
          {SQUARES.map(([bonus, effect]) => (
            <li key={bonus}>
              <span
                className={styles.square}
                style={{ background: BONUS_COLORS[bonus].fill, color: BONUS_COLORS[bonus].text }}
                aria-hidden="true"
              >
                {bonus.split(" ")[0]}
                <br />
                {bonus.split(" ")[1]}
                <br />
                score
              </span>
              <span>{effect}</span>
            </li>
          ))}
        </ul>
        <Sum
          title="SQUAD, starting at K8"
          lines={[
            ["Q on a double letter", "10 × 2 = 20"],
            ["S, U, A and D", "1 + 1 + 1 + 2 = 5"],
            ["The word, with D on a triple word", "25 × 3 = 75"],
            ["OS, going down", "1 + 1 = 2"],
            ["Points for the move", "77"],
          ]}
        />
        <p>Use all seven tiles in one word and you get 50 points more, added after the word is scored.</p>
      </>
    ),
  },
  {
    slug: "blanks-and-swaps",
    title: "Blanks and swaps",
    example: QUIZ,
    text: (
      <>
        <p>A blank can be any letter. It shows that letter in red, and it is worth nothing.</p>
        <Sum
          title="QUIZ, with a blank for I"
          lines={[
            ["Q, U and Z", "10 + 1 + 10 = 21"],
            ["I, a blank", "0"],
            ["The word, with Q on the center square", "21 × 2 = 42"],
            ["Points for the move", "42"],
          ]}
        />
        <p>
          You can swap any of your tiles instead of making a word. New ones come out of the bag first, and then
          yours go back in. A swap uses one of your seven words.
        </p>
      </>
    ),
  },
  {
    slug: "what-a-bot-gets",
    title: "What a bot gets",
    example: CAT,
    text: (
      <>
        <p>
          A bot is a Python file with one function. It is called once for each of the seven words. This is what it
          gets after CAT.
        </p>
        <pre>def make_move(board, rack, bag, words_left):</pre>
        <Facts
          facts={[
            ["board", <code key="board">{'{("H", 8): "C",\n ("I", 8): "A",\n ("J", 8): "T"}'}</code>],
            ["rack", <code key="rack">{'["S", "I", "E", "Z", "O", "N", "?"]'}</code>],
            ["bag", <code key="bag">{'{"A": 8, "B": 2, "C": 1, ... "?": 1}'}</code>],
            ["words_left", <code key="words_left">6</code>],
          ]}
        />
        <p>Columns are the letters A to O, and rows are the numbers 1 to 15, from the top.</p>
        <p>
          A blank on the rack or in the bag is <code>&quot;?&quot;</code>. On the board it is a lowercase letter.
        </p>
      </>
    ),
  },
  {
    slug: "what-it-returns",
    title: "What it returns",
    example: SIZE_AND_CATS,
    text: (
      <>
        <p>A list with each letter and the square it goes on.</p>
        <pre>{moveAsPython(SIZE_AND_CATS.move)}</pre>
        <Facts
          facts={[
            [
              "A blank",
              <>
                The lowercase letter it stands for: <code>(&quot;s&quot;, (&quot;K&quot;, 8))</code>
              </>,
            ],
            [
              "A swap",
              <>
                Each tile to swap, sent to A and -1: <code>[(&quot;Z&quot;, (&quot;A&quot;, -1))]</code>
              </>,
            ],
            [
              "A pass",
              <>
                An empty list: <code>[]</code>
              </>,
            ],
          ]}
        />
        <p>A swap and a pass each use one of the seven words.</p>
      </>
    ),
  },
  {
    slug: "words-and-limits",
    title: "Words and limits",
    example: SIZE_AND_CATS,
    text: (
      <>
        <p>
          <code>check_word()</code> is there without an import. It says if a word is in the dictionary.
        </p>
        <pre>{'check_word("cats")   # True\ncheck_word("catz")   # False'}</pre>
        <Facts
          facts={[
            ["Each move", "Half a second."],
            ["Loading", "5 seconds, for the code outside make_move."],
            ["Imports", "Python’s standard library. A judged bot has no network and cannot write files."],
            ["print()", "Shows in the browser’s console."],
          ]}
        />
        <p>
          A move that is late or not allowed ends that game, and so does an error in the code. The points so far
          stand.
        </p>
        <p>
          Python can run slower in a browser than where bots are judged. A move that is a little late here could be
          in time there.
        </p>
        <p>Several games can share one Python, so what a bot remembers can carry over to its next game.</p>
      </>
    ),
  },
  {
    slug: "a-first-bot",
    title: "A first bot",
    text: (
      <>
        <p>This bot plays the first word it finds. It opens with the longest word on its rack.</p>
        <p>After that it hangs a short word down from a letter with nothing around the squares below it.</p>
        <p>It never uses a blank or a swap, and it does not look at points. It scores about 41 in a game.</p>
        <p>Open it in the editor and change it, or keep the function’s first line and start over.</p>
        <p>When it plays well, submit it. Its average over ten new games is its place on the leaderboard.</p>
      </>
    ),
  },
];
