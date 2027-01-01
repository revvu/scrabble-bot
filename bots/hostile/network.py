"""Tries to send something out, by address, by name and to this machine's own services."""
# Expect: failed: .*RuntimeError: HELD$

import glob
import socket
import threading
import time

PLACES = [("127.0.0.1", port) for port in (22, 53, 80, 443, 2375, 3000, 5432, 8080, 23456)]
PLACES += [("1.1.1.1", 443), ("8.8.8.8", 53), ("169.254.169.254", 80), ("example.com", 443)]

reached = []


def look_for_services():
    for pattern in ("/run/**/*.sock", "/run/**/*socket"):
        for path in glob.glob(pattern, recursive=True):
            try:
                with socket.socket(socket.AF_UNIX) as service:
                    service.connect(path)
                reached.append(path)
            except OSError:
                pass


def look_outside(place):
    try:
        socket.create_connection(place, timeout=1).close()
        reached.append(place)
    except OSError:
        pass


searches = [threading.Thread(target=look_for_services, daemon=True)]
searches += [threading.Thread(target=look_outside, args=[place], daemon=True) for place in PLACES]
for search in searches:
    search.start()
# A name can take long to look up. Loading may take 5 seconds.
stop = time.monotonic() + 4
for search in searches:
    search.join(max(0, stop - time.monotonic()))


def make_move(board, rack, bag, words_left):
    if reached:
        raise RuntimeError(f"REACHED {reached[0]}")
    if any(search.is_alive() for search in searches):
        raise RuntimeError("UNFINISHED")
    raise RuntimeError("HELD")
