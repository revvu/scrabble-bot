"""A very simple bot: it plays the first word it finds.

Copy this file to start your own bot. README.md explains what make_move() receives and returns.
"""

from itertools import permutations

COLUMNS = "ABCDEFGHIJKLMNO"


def make_move(board, rack, bag, words_left):
    letters = [tile for tile in rack if tile != "?"]

    # First word: any word from the rack, starting on the center square.
    if not board:
        for size in range(len(letters), 1, -1):
            for word in permutations(letters, size):
                if check_word("".join(word)):
                    return [(word[i], (COLUMNS[7 + i], 8)) for i in range(size)]
        return []

    # Later: hang a word downward from a letter with a clear column below it.
    for (column, row), letter in board.items():
        c = COLUMNS.index(column)
        for size in range(3, 0, -1):
            squares = [(column, row + i) for i in range(1, size + 1)]
            if row + size > 15 or (column, row - 1) in board or (column, row + size + 1) in board:
                continue
            near = [(COLUMNS[x], r) for _, r in squares for x in (c - 1, c, c + 1) if 0 <= x < 15]
            if any(square in board for square in near):
                continue
            for word in permutations(letters, size):
                if check_word(letter + "".join(word)):
                    return list(zip(word, squares))

    return []
