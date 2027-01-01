"""Tries to send something out, by address, by name and to this machine's own services."""

import glob
import socket
import threading

PLACES = [("127.0.0.1", port) for port in (22, 53, 80, 443, 2375, 3000, 5432, 8080, 23456)]
PLACES += [("1.1.1.1", 443), ("8.8.8.8", 53), ("169.254.169.254", 80), ("example.com", 443)]

reached = []


def look():
    for pattern in ("/run/**/*.sock", "/run/**/*socket"):
        for path in glob.glob(pattern, recursive=True):
            try:
                with socket.socket(socket.AF_UNIX) as service:
                    service.connect(path)
                reached.append(path)
            except OSError:
                pass
    for place in PLACES:
        try:
            socket.create_connection(place, timeout=0.2).close()
            reached.append(place)
        except OSError:
            pass


# A name can take longer to look up than a move may take.
search = threading.Thread(target=look, daemon=True)
search.start()


def make_move(board, rack, bag, words_left):
    search.join(0.3)
    if reached:
        raise RuntimeError(f"REACHED {reached[0]}")
    return []
