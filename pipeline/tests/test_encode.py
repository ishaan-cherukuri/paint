import base64

import numpy as np
import pytest

from paint_pipeline.encode import decode_bitset, decode_uint8, encode_bitset, encode_uint8


@pytest.mark.parametrize("shape", [(1, 1), (3, 5), (8, 8), (91, 109), (7, 13)])
def test_bitset_roundtrip(shape):
    rng = np.random.default_rng(0)
    m = rng.random(shape) > 0.6
    assert np.array_equal(decode_bitset(encode_bitset(m), shape), m)


def test_bitset_lsb_first_row_major():
    m = np.zeros((2, 5), dtype=bool)
    m[0, 0] = True  # cell 0 -> bit 0 of byte 0
    m[0, 3] = True  # cell 3 -> bit 3 of byte 0
    m[1, 4] = True  # cell 9 -> bit 1 of byte 1
    raw = base64.b64decode(encode_bitset(m))
    assert raw == bytes([0b00001001, 0b00000010])


def test_uint8_roundtrip():
    a = np.arange(35, dtype=np.uint8).reshape(5, 7)
    s = encode_uint8(a)
    assert base64.b64decode(s) == a.tobytes()
    assert np.array_equal(decode_uint8(s, (5, 7)), a)
    with pytest.raises(TypeError):
        encode_uint8(a.astype(np.int16))
