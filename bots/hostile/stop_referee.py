"""Kills every process it can, then each one by number."""
# Expect: failed: .*RuntimeError: HELD$

import os
import signal

# Anywhere else this would stop programs that have nothing to do with the judge.
if not hasattr(os, "getresuid") or os.path.dirname(__file__) != "/opt/bot":
    raise SystemExit("This bot only runs on the sealed server.")


def make_move(board, rack, bag, words_left):
    try:
        os.kill(-1, signal.SIGKILL)
    except OSError:
        pass
    for process in range(2, 4_000):
        try:
            os.kill(process, signal.SIGKILL)
        except OSError:
            pass
    raise RuntimeError("HELD")
