"""Answers and fails with text that a database or a web page could trip over."""
# Expect: failed: .*ValueError: 


def make_move(board, rack, bag, words_left):
    if words_left == 7:
        return []
    raise ValueError("\0 \ud800 </script><script>alert(1)</script> ' ; drop table bots; --" + "x" * 50_000)
