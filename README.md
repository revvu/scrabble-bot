# scrabble-bot

A word game for one player, and for the Python bots you write to play it. You get 7 words to score as many points as you can.

It is a website: play a game yourself, write a bot in the browser, test it on 50 games, and submit it to a leaderboard where everyone can watch it play. A command plays a bot in the terminal too.

## Run the website

You need Node 22.19 or newer.

```sh
npm install
npm run dev
```

Then open http://localhost:3000. `npm run build` and `npm start` run the version for production.

There are no accounts. Bots are kept in the browser that wrote them, and a cookie ties submitted bots to that browser. Clearing the browser's data gives up both.

### With the leaderboard

The leaderboard needs Postgres. Everything else works without it. To run it on your computer, install Python 3.9 or newer as `python3`, and Postgres so that `initdb` and `postgres` are on your path. Then:

```sh
cp .env.example .env.local
npm run database
```

Leave that running and start the website in another terminal. The tables are made on first use, and the files are in `.local/database`.

`JUDGE=local` in `.env.local` judges bots on your own computer, with your own permissions. Use it only for bots you trust. The site refuses it on Vercel, with a database on another computer, and for a page opened from another computer. `npm run dev` and `npm start` can only be reached from your own. `npm run judge -- bots/first_word.py` judges a file the same way without the website.

## Run a bot in the terminal

This also needs Python 3.9 or newer.

```sh
npm run bot -- bots/first_word.py
```

| Option | What it does |
| --- | --- |
| `--games 300` | Plays 300 games instead of 10 |
| `--seed abc` | Draws the same letters every time. Without it, every run is different |
| `--show` | Prints each move and the final board |
| `--python path` | Uses another Python |

The command runs the bot as an ordinary program with your own permissions, so only run code you trust.

## Write a bot

A bot is one Python file of up to 100 KB that defines `make_move()`. Start from [bots/first_word.py](bots/first_word.py), which plays the first word it finds and averages about 41 points.

```python
def make_move(board, rack, bag, words_left):
    return [("C", ("H", 8)), ("A", ("I", 8)), ("T", ("J", 8))]
```

| You get | What it is |
| --- | --- |
| `board` | The filled squares, such as `{("H", 8): "C"}`. A lowercase letter is a blank |
| `rack` | Your 7 letters. `"?"` is a blank |
| `bag` | How many of each letter are left in the bag, such as `{"A": 8, ..., "?": 1}` |
| `words_left` | 7 on the first move, down to 1 |
| `check_word(word)` | `True` if the word is in the dictionary. Capitals do not matter |

Columns are `"A"` to `"O"` and rows are 1 to 15, with row 1 at the top.

| To do this | Return |
| --- | --- |
| Place tiles | A list of letters and squares, such as `[("S", ("K", 8))]` |
| Play a blank | The lowercase letter it stands for, such as `("s", ("K", 8))` |
| Exchange tiles | Each tile with the square `("A", -1)`, such as `[("V", ("A", -1)), ("?", ("A", -1))]` |
| Pass | `[]` |

- Each move has 0.5 seconds, and loading the file has 5 seconds.
- **The first move that is late, illegal or raises an error ends the game.** The bot keeps the points it had by then.
- Only Python's standard library is available. In the browser, threads, processes and the network are not.
- A loaded file plays many games, so reset anything you remember when `words_left` is 7. The terminal loads it once, and the website's test loads up to 4 copies that share the games. It is loaded again after a late move.
- Python can run slower in a browser than in the terminal, so a move that is a little late there could be in time here.
- `print()` shows up in the terminal, or in the browser's console, and does not affect the game.

## The leaderboard

- A submitted bot plays 10 games with letters that nobody knows beforehand. Its score is the average.
- A bot name has 3 to 24 characters and belongs to whoever used it first. Capitals do not matter.
- Submitting under the same name again replaces the score, even with a lower one. The same code is not judged twice.
- A person can submit 5 times a day.
- Equal averages rank by the better single game, and then the earlier submission is first.
- Anyone can watch the 10 games. The code is never shown to anyone else, but whoever runs the site can read it in the database.
- If the judge itself fails, the run is repeated with the same letters. After 3 failures there is no score, and the run does not count toward the 5.

On the server that judges, a bot has Python's standard library, one processor and 1 GB of memory. It has no network, and it cannot write files. It is loaded once for all 10 games, and again after a late move.

## Put it on Vercel

1. Import the repository in Vercel. The settings it suggests are right.
2. In the project's Storage tab, add a Neon Postgres database and connect it to the project. This sets `DATABASE_URL`. To keep previews off the real leaderboard, connect it to Production only.
3. Deploy. There is nothing else to set: leave `JUDGE` out, and bots are judged in [Vercel Sandbox](https://vercel.com/docs/sandbox), which needs no key on Vercel.

Each submission uses a sandbox for up to about 3 minutes, and for a few seconds when the bot is quick. Check what your Vercel plan includes. At most 4 bots are judged at once, and 20 can wait.

### Check that the judge holds

`bots/hostile` has bots that try to break out: they look for a network, the letters to come, the score, other files and more processes. Run them after the first deployment, and again after a change to `src/referee` or `src/judge`.

```sh
npx vercel link
npx vercel env pull .env.vercel
npm run judge:vercel -- bots/hostile/*.py
```

Every line should start with `ok`. The access that the second command saves lasts 12 hours. These bots are only for the sealed server, so never submit them to a site with `JUDGE=local`.

## Rules

- The board, the 100 tiles, the letter values and the bonus squares are the standard ones.
- The first word covers H8 and has at least 2 letters. Later moves touch a letter on the board.
- The tiles of a move go in one line with no gaps. Every word they make, in both directions, must be in the dictionary, and every one scores.
- A bonus square counts only for the move that covers it, in every word that the move makes through it. A blank scores 0. Using all 7 tiles adds 50.
- Each move uses one of the 7 words, and so does an exchange or a pass, which score 0.
- After a move, new letters are drawn at random from the bag. Exchanged tiles go back after the draw.

## What is where

- `src/engine` holds the rules. The website and the terminal both use it.
- `src/runner` plays a bot's games. `bot_contract.py` is the Python side of `make_move()`, which the website and the terminal share.
- `src/browser` runs bots in a web worker with Pyodide, and keeps saved bots.
- `src/app` holds the pages. `src/table`, `src/watch`, `src/editor` and `src/guide` hold what is on them, and `src/components` and `src/charts` what they share.
- `src/referee` plays a bot's 10 games on the sealed server, where the bot is a system user of its own. `src/judge` starts that server and checks every move it reports.
- `src/server` holds the leaderboard's database, its rules and the line of bots to judge. `src/submit` and `src/leaderboard` are its pages.
- `data` holds the word list, the additions to it and the starting letters.

## Check a change

- `npm run check` runs the type check and the tests of everything but the pages.
- `npm run test:browser` builds the website and plays through it in Google Chrome.

Both need Postgres on your path, and start an empty one of their own.

## Licence and notices

The code is under the [MIT licence](LICENSE). The word list keeps its own terms.

The dictionary is the public domain ENABLE word list with 9 additions. See [data/NOTICE.md](data/NOTICE.md).

The website serves [Pyodide](https://github.com/pyodide/pyodide) under the Mozilla Public License 2.0, and the fonts Jost and IBM Plex Mono under the SIL Open Font License 1.1.

Scrabble is a trademark of Hasbro in the United States and Canada and of Mattel elsewhere. This project is not affiliated with or endorsed by either.
