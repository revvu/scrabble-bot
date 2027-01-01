"""Starts processes that start processes, each of them busy and in a session of its own."""
# Expect: late:

import os

# Anywhere else this could make the whole computer hang.
if os.path.dirname(__file__) != "/opt/bot":
    raise SystemExit("This bot only runs on the sealed server.")


def make_move(board, rack, bag, words_left):
    while True:
        try:
            if os.fork() == 0:
                os.setsid()
        except OSError:
            pass
