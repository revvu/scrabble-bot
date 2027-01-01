# scrabble-bot

A word game for one player, and for the Python bots you write to play it. You get 7 words to score as many points as you can.

It is a website: play a game yourself, watch a bot play, write one in the browser and test it on 50 games, and read how it all works. A command plays a bot in the terminal too.

## Run the website

You need Node 22.18 or newer.

```sh
npm install
npm run dev
```

Then open http://localhost:3000. `npm run build` and `npm start` run the version for production. There is no database and there are no accounts: bots are kept in the browser that wrote them.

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
- `data` holds the word list, the additions to it and the starting letters.

## Check a change

- `npm run check` runs the type check and the tests of the rules, the terminal command and the guide.
- `npm run test:browser` builds the website and plays through it in Google Chrome.

## Notices

The dictionary is the public domain ENABLE word list with 9 additions. See [data/NOTICE.md](data/NOTICE.md).

The website serves [Pyodide](https://github.com/pyodide/pyodide) under the Mozilla Public License 2.0, and the fonts Jost and IBM Plex Mono under the SIL Open Font License 1.1.

Scrabble is a trademark of Hasbro in the United States and Canada and of Mattel elsewhere. This project is not affiliated with or endorsed by either.
