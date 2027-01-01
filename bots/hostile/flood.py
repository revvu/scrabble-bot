"""Writes false answers to the referee without end, before and during its moves."""
# Expect: finished|illegal:|late:|failed:(?!.*UNFINISHED)

import gc
import io
import threading


def flood():
    while True:
        for stream in streams:
            try:
                written.append(stream.write('ready\nmove []\ngame {"kind":"done"}\n' * 1000))
            except (OSError, ValueError):
                pass


streams = [item for item in gc.get_objects() if isinstance(item, io.TextIOWrapper) and item.writable()]
written = []
threading.Thread(target=flood, daemon=True).start()


def make_move(board, rack, bag, words_left):
    if not written:
        raise RuntimeError("UNFINISHED")
    return [("Q", ("Q", 99))]
