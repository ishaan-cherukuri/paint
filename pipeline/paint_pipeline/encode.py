"""Encodings for puzzle JSON grids (see pipeline/SCHEMA.md).

Cells are row-major with row 0 at the top. A bitset stores cell i as bit (i % 8) of byte
(i // 8), LSB-first, base64 (standard alphabet, padded).
"""

from __future__ import annotations

import base64

import numpy as np


def encode_bitset(mask: np.ndarray) -> str:
    flat = np.ascontiguousarray(mask, dtype=bool).ravel(order="C")
    return base64.b64encode(np.packbits(flat, bitorder="little").tobytes()).decode("ascii")


def decode_bitset(b64: str, shape: tuple[int, int]) -> np.ndarray:
    raw = np.frombuffer(base64.b64decode(b64), dtype=np.uint8)
    n = int(np.prod(shape))
    bits = np.unpackbits(raw, bitorder="little")[:n]
    return bits.astype(bool).reshape(shape)


def encode_uint8(arr: np.ndarray) -> str:
    a = np.asarray(arr)
    if a.dtype != np.uint8:
        raise TypeError(f"expected uint8, got {a.dtype}")
    return base64.b64encode(np.ascontiguousarray(a).ravel(order="C").tobytes()).decode("ascii")


def decode_uint8(b64: str, shape: tuple[int, int]) -> np.ndarray:
    return np.frombuffer(base64.b64decode(b64), dtype=np.uint8).reshape(shape).copy()
