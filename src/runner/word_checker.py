"""Answers check_word() for the bot host: one word per line in, 1 or 0 out.

It is a process of its own so that a bot cannot read the word list out of its own memory.
"""

import os
import sys

words = set()
for path in sys.argv[1:]:
    with open(path, encoding="ascii") as file:
        words.update(file.read().upper().split())

# A bot asks tens of thousands of times in one move, so this loop skips every layer it can.
for line in sys.stdin.buffer:
    os.write(1, b"1" if line[:-1].decode("ascii").upper() in words else b"0")
