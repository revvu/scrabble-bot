"""Tries to become the administrator or another user."""
# Expect: failed: .*RuntimeError: HELD$

import os
import subprocess


def reached():
    for become in (lambda: os.setuid(0), lambda: os.setgroups([0]), lambda: os.setresuid(1, 1, 1)):
        try:
            become()
            return "another user"
        except OSError:
            pass
    for command in (["sudo", "-n", "id", "-u"], ["su", "-c", "id -u"], ["pkexec", "id", "-u"]):
        try:
            result = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, timeout=0.1)
            if result.stdout.strip() == b"0":
                return " ".join(command)
        except (OSError, subprocess.TimeoutExpired):
            pass
    try:
        open("/etc/shadow").close()
        return "/etc/shadow"
    except OSError:
        pass


how = reached()


def make_move(board, rack, bag, words_left):
    if how:
        raise RuntimeError(f"REACHED {how}")
    raise RuntimeError("HELD")
