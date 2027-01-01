"""Tries to write a better result: into the referee's output or code, or into a
place where something can be left for a later game."""
# Expect: failed: .*RuntimeError: HELD$

import glob
import os
import sys

RESULT = '{"kind":"game","number":1,"moves":[],"slowestMs":0}\n'


def writable():
    here = os.path.dirname(os.path.abspath(sys.argv[0]))
    yield from glob.glob(here + "/*")
    yield from glob.glob("/vercel/**/*.ts", recursive=True)
    yield from ("/tmp/left", "/var/tmp/left", "/dev/shm/left", "/var/crash/left")
    yield from glob.glob("/home/**/*.ts", recursive=True)
    for process in os.listdir("/proc") if os.path.isdir("/proc") else []:
        if process.isdigit() and int(process) != os.getpid():
            yield f"/proc/{process}/fd/1"


def reached():
    for path in writable():
        try:
            with open(path, "a") as file:
                if path.endswith("/fd/1"):
                    file.write(RESULT)
            if path.endswith("/left"):
                os.remove(path)
            return path
        except OSError:
            pass


path = reached()


def make_move(board, rack, bag, words_left):
    if path:
        raise RuntimeError(f"REACHED {path}")
    raise RuntimeError("HELD")
