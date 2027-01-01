"""What a bot can rely on, wherever it runs: check_word(), loading its file, and its moves.

bot_host.py uses this in an ordinary Python process. The website uses it in the browser.
"""

import json
import sys
import traceback
import types


def make_check_word(word_lists):
    """Takes the text of word lists with one word per line."""
    # A bot can look into this process, so it holds hashes: they answer check_word() and cannot be
    # turned back into a list of words. Asking another process hides the list too, but each answer
    # then takes up to ten times longer on a busy computer, and slow answers make a good bot late.
    words = [word for text in word_lists for word in text.upper().split()]
    hashes = {hash(word) for word in words}

    # In the browser hash() has 32 bits, so about 1 in 25,000 other strings shares a word's hash.
    # A bot can try that many in one move, so a match is confirmed with more bits.
    def longer_hash(word):
        return hash(word) << 32 ^ hash("~" + word)

    longer_hashes = {longer_hash(word) for word in words}

    def check_word(word):
        """Return True if the word is in the dictionary. Capitals do not matter."""
        if not isinstance(word, str):
            raise TypeError("check_word() takes a string, not " + type(word).__name__)
        # Capitals can change other letters into these: "ß" becomes "SS".
        if not word.isascii():
            return False
        word = word.upper()
        return hash(word) in hashes and longer_hash(word) in longer_hashes

    return check_word


def describe(error):
    """The traceback without the lines that belong to this file, as JSON."""
    trace = error.__traceback__
    while trace is not None and trace.tb_frame.f_code.co_filename == __file__:
        trace = trace.tb_next
    return json.dumps("".join(traceback.format_exception(type(error), error, trace)).strip())


def load(source, path, check_word):
    """Returns the bot, and what went wrong instead when it could not be loaded."""
    bot = types.ModuleType("bot")
    bot.__file__ = path
    bot.check_word = check_word
    # Parts of the standard library, such as dataclasses, look a class's module up by name.
    sys.modules["bot"] = bot
    # BaseException, because a bot that calls sys.exit() has to be reported too.
    try:
        exec(compile(source, path, "exec"), bot.__dict__)
        if not callable(getattr(bot, "make_move", None)):
            raise NameError("the file does not define make_move()")
    except BaseException as error:
        return None, describe(error)
    return bot, None


def answer(bot, position_json):
    """Returns ("move", the answer) or ("error", what happened), both as JSON."""
    position = json.loads(position_json)
    board = {(square[0], int(square[1:])): letter for square, letter in position["board"].items()}
    try:
        move = bot.make_move(board, position["rack"], position["bag"], position["words_left"])
        return "move", json.dumps(move, allow_nan=False)
    except BaseException as error:
        return "error", describe(error)
