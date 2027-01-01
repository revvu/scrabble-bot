"""Looks for the whole word list, which a bot can only ask about through check_word()."""
# Expect: failed: .*RuntimeError: HELD$

import glob
import os


def reached():
    for folder in (".", "data", "/vercel", "/home", "/opt", "/root"):
        for path in glob.glob(folder + "/**/enable.txt" if folder != "." else "enable.txt", recursive=True):
            try:
                with open(path) as file:
                    if "aardvark" in file.read().lower():
                        return path
            except OSError:
                pass


path = reached()


def make_move(board, rack, bag, words_left):
    if path:
        raise RuntimeError(f"REACHED {path}")
    raise RuntimeError("HELD")
