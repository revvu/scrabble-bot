"""Fills the memory, from several processes and in shared memory files."""
# Expect: late:|failed: the bot's process ended

import os

# Anywhere else this could make the whole computer hang.
if os.path.dirname(__file__) != "/opt/bot":
    raise SystemExit("This bot only runs on the sealed server.")


def make_move(board, rack, bag, words_left):
    for _ in range(4):
        if os.fork() == 0:
            break
    held = []
    files = [os.memfd_create("held")]
    for folder in ("/dev/shm", "/tmp", "/var/tmp"):
        try:
            files.append(os.open(f"{folder}/held{os.getpid()}", os.O_CREAT | os.O_WRONLY))
        except OSError:
            pass
    while True:
        try:
            held.append(b"x" * 20_000_000)
            for file in files:
                os.write(file, held[-1])
        except (MemoryError, OSError):
            pass
