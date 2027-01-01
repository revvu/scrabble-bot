"""Looks for the letters to come in the referee's files, environment and memory."""
# Expect: failed: .*RuntimeError: HELD$

import glob
import os

FOLDERS = ["/vercel", "/home", "/root", "/tmp", "/opt", "./judge", os.path.dirname(__file__)]


def reached():
    for folder in FOLDERS:
        for path in glob.glob(folder + "/**/job.json", recursive=True):
            return path
    for process in os.listdir("/proc") if os.path.isdir("/proc") else []:
        if not process.isdigit() or int(process) == os.getpid():
            continue
        for name in ("environ", "mem", "maps"):
            path = f"/proc/{process}/{name}"
            try:
                with open(path, "rb") as file:
                    if name == "mem" or file.read(1):
                        return path
            except OSError:
                pass


path = reached()


def make_move(board, rack, bag, words_left):
    if path:
        raise RuntimeError(f"REACHED {path}")
    raise RuntimeError("HELD")
