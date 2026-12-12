"""Tests run fully offline: any socket creation fails."""

import socket

import pytest


class _NoNetwork(socket.socket):
    def __init__(self, *args, **kwargs):
        raise RuntimeError("network access is disabled in tests")


@pytest.fixture(autouse=True)
def _block_network(monkeypatch):
    monkeypatch.setattr(socket, "socket", _NoNetwork)
    monkeypatch.setattr(socket, "create_connection", _NoNetwork)
    yield


@pytest.fixture
def ras_shape():
    return (6, 7, 5)  # i (L->R), j (P->A), k (I->S)
