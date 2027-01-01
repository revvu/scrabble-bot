"""Loads one bot file and plays its moves for the game runner.

Each message is one line. This program writes:
    ready                   the bot is loaded
    failed "what happened"  the bot could not be loaded
    move [...]              the bot's answer
    error "what happened"   make_move() raised an error
The runner writes one position as JSON for each move.
"""

import json
import os
import sys
import traceback
import types

BOT_FILE, *WORD_LISTS = sys.argv[1:]

# The bot gets its own standard streams, so a print() cannot be taken for a message.
requests = os.fdopen(os.dup(0), "r", encoding="utf-8")
replies = os.fdopen(os.dup(1), "w", encoding="utf-8")
nothing = os.open(os.devnull, os.O_RDONLY)
os.dup2(nothing, 0)
os.close(nothing)
os.dup2(2, 1)


def hash_words(paths):
    hashes = set()
    for path in paths:
        with open(path, encoding="ascii") as file:
            hashes.update(hash(word) for word in file.read().upper().split())
    return hashes


# A bot can look into this process, so it holds hashes: they answer check_word() and cannot be
# turned back into a list of words. Asking another process hides the list too, but each answer
# then takes up to ten times longer on a busy computer, and slow answers make a good bot late.
WORD_HASHES = hash_words(WORD_LISTS)


def send(kind, *rest):
    replies.write(" ".join((kind, *rest)) + "\n")
    replies.flush()


def check_word(word):
    """Return True if the word is in the dictionary. Capitals do not matter."""
    if not isinstance(word, str):
        raise TypeError("check_word() takes a string, not " + type(word).__name__)
    # Capitals can change other letters into these: "ß" becomes "SS".
    return word.isascii() and hash(word.upper()) in WORD_HASHES


def describe(error):
    """The traceback without the lines that belong to this file."""
    trace = error.__traceback__
    while trace is not None and trace.tb_frame.f_code.co_filename == __file__:
        trace = trace.tb_next
    return "".join(traceback.format_exception(type(error), error, trace)).strip()


def load(path):
    bot = types.ModuleType("bot")
    bot.__file__ = path
    bot.check_word = check_word
    # Parts of the standard library, such as dataclasses, look a class's module up by name.
    sys.modules["bot"] = bot
    with open(path, "rb") as file:
        exec(compile(file.read(), path, "exec"), bot.__dict__)
    if not callable(getattr(bot, "make_move", None)):
        raise NameError("the file does not define make_move()")
    return bot


def main():
    # Otherwise a bot could import the runner's own files.
    del sys.path[0]
    # BaseException, because a bot that calls sys.exit() has to be reported too.
    try:
        bot = load(BOT_FILE)
    except BaseException as error:
        send("failed", json.dumps(describe(error)))
        return
    send("ready")

    for line in requests:
        position = json.loads(line)
        board = {(square[0], int(square[1:])): letter for square, letter in position["board"].items()}
        try:
            move = bot.make_move(board, position["rack"], position["bag"], position["words_left"])
            answer = "move", json.dumps(move, allow_nan=False)
        except BaseException as error:
            answer = "error", json.dumps(describe(error))
        sys.stdout.flush()
        send(*answer)


main()
