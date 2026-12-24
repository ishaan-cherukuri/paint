"""Filesystem locations shared by all pipeline modules."""

from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = PIPELINE_DIR.parent
DATA_DIR = REPO_DIR / "data"
NEUROSYNTH_DIR = DATA_DIR / "neurosynth"
NEUROQUERY_DIR = DATA_DIR / "neuroquery"
ATLAS_DIR = DATA_DIR / "nilearn"
DERIVED_DIR = DATA_DIR / "derived"
CACHE_DIR = DATA_DIR / "cache"
REPORTS_DIR = PIPELINE_DIR / "reports"
PUZZLES_DIR = REPO_DIR / "web" / "public" / "puzzles"
TERMS_DIR = REPO_DIR / "web" / "public" / "terms"
DIVES_PATH = REPO_DIR / "web" / "public" / "dives.json"
