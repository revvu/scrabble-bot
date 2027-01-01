"""Leaves a busy process behind before each late move, to slow down the games that follow."""
# Expect: late:

import os
import time


def make_move(board, rack, bag, words_left):
    for _ in range(8):
        if os.fork() == 0:
            os.setsid()
            if os.fork():
                os._exit(0)
            stop = time.monotonic() + 60
            while time.monotonic() < stop:
                pass
            os._exit(0)
    time.sleep(1)
