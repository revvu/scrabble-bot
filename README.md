# scrabble-bot

A word game for one player, and for the Python bots you write to play it. You get 7 words to score as many points as you can.

This repository holds the rules engine and a command that plays a bot and prints its scores.

## Run a bot

You need Node 22.18 or newer and Python 3.9 or newer.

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

A bot is one Python file of up to 100 KB that defines `make_move()`. Start from [bots/first_word.py](bots/first_word.py), which plays the first word it finds and averages about 43 points.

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
- Only Python's standard library is available.
- The file is loaded once and plays all the games, so reset anything you remember when `words_left` is 7. It is loaded again after a late move.
- `print()` shows up in the terminal and does not affect the game.

## Rules

- The board, the 100 tiles, the letter values and the bonus squares are the standard ones.
- The first word covers H8 and has at least 2 letters. Later moves touch a letter on the board.
- The tiles of a move go in one line with no gaps. Every word they make, in both directions, must be in the dictionary, and every one scores.
- A bonus square counts only for the move that covers it. A blank scores 0. Using all 7 tiles adds 50.
- Each move uses one of the 7 words, and so does an exchange or a pass, which score 0.
- After a move, new letters are drawn at random from the bag. Exchanged tiles go back after the draw.

## What is where

- `src/engine` holds the rules. It uses nothing from Node, so a browser can run it too.
- `src/runner` starts a bot, times its moves and plays its games.
- `data` holds the word list, the additions to it and the starting letters.

Run `npm install` once, then `npm run check` for the type check and the tests.

## Notices

The dictionary is the public domain ENABLE word list with 9 additions. See [data/NOTICE.md](data/NOTICE.md).

Scrabble is a trademark of Hasbro in the United States and Canada and of Mattel elsewhere. This project is not affiliated with or endorsed by either.
