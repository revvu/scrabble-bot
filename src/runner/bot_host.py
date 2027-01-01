"""Loads one bot file and plays its moves for the game runner.

Each message is one line. This program writes:
    ready                   the bot is loaded
    failed "what happened"  the bot could not be loaded
    move [...]              the bot's answer
    error "what happened"   make_move() raised an error
The runner writes the word lists as JSON first, and then one position for each move.
"""

import json
import os
import sys

import bot_contract

BOT_FILE = sys.argv[1]

# The bot gets its own standard streams, so a print() cannot be taken for a message.
requests = os.fdopen(os.dup(0), "r", encoding="utf-8")
replies = os.fdopen(os.dup(1), "w", encoding="utf-8")
nothing = os.open(os.devnull, os.O_RDONLY)
os.dup2(nothing, 0)
os.close(nothing)
os.dup2(2, 1)


def send(*parts):
    replies.write(" ".join(parts) + "\n")
    replies.flush()


def read(path):
    with open(path, "rb") as file:
        return file.read()


def main():
    # Otherwise a bot could import the runner's own files.
    del sys.path[0]
    check_word = bot_contract.make_check_word(json.loads(requests.readline()))
    bot, problem = bot_contract.load(read(BOT_FILE), BOT_FILE, check_word)
    if problem is not None:
        send("failed", problem)
        return
    send("ready")

    for line in requests:
        kind, body = bot_contract.answer(bot, line)
        sys.stdout.flush()
        send(kind, body)


main()
