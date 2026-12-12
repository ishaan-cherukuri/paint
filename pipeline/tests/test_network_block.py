import socket

import pytest


def test_sockets_blocked():
    with pytest.raises(RuntimeError):
        socket.socket()
