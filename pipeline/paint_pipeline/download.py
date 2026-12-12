"""Download raw inputs into ``data/``. This is the ONLY module that touches the network.

Idempotent: every fetcher used here skips files that already exist.

Downloads:
* Neurosynth v7 (coordinates, metadata, abstract-term tf-idf features) via
  ``nimare.extract.fetch_neurosynth``.
* NeuroQuery pretrained model via ``neuroquery.fetch_neuroquery_model``.
* Harvard-Oxford cortical + subcortical max-probability atlases (2 mm) via nilearn,
  used only for region names.
"""

from __future__ import annotations

import json
from pathlib import Path

from paint_pipeline.paths import ATLAS_DIR, DATA_DIR, NEUROQUERY_DIR, NEUROSYNTH_DIR

ATLAS_NAMES = ("cort-maxprob-thr25-2mm", "sub-maxprob-thr25-2mm")


def download_neurosynth() -> list[dict]:
    from nimare.extract import fetch_neurosynth

    NEUROSYNTH_DIR.mkdir(parents=True, exist_ok=True)
    # NiMARE docs: for term-based workflows use source="abstract", vocab="terms".
    files = fetch_neurosynth(
        data_dir=str(NEUROSYNTH_DIR),
        version="7",
        overwrite=False,
        return_type="files",
        source="abstract",
        vocab="terms",
    )
    return files


def download_neuroquery() -> str:
    from neuroquery import fetch_neuroquery_model

    NEUROQUERY_DIR.mkdir(parents=True, exist_ok=True)
    return str(fetch_neuroquery_model(data_dir=str(NEUROQUERY_DIR)))


# nilearn's fetcher pulls HarvardOxford.tgz from NITRC, which (Dec 2026) serves a bot-check
# HTML page instead of the archive. The same files are published by the FSL project in its
# official atlas repository; we place them in the directory layout nilearn expects
# (<data_dir>/fsl/data/atlases/...) so ``fetch_atlas_harvard_oxford`` then loads them locally.
FSL_ATLAS_RAW = "https://git.fmrib.ox.ac.uk/fsl/data_atlases/-/raw/master/"
ATLAS_FILES = (
    "HarvardOxford/HarvardOxford-cort-maxprob-thr25-2mm.nii.gz",
    "HarvardOxford/HarvardOxford-sub-maxprob-thr25-2mm.nii.gz",
    "HarvardOxford-Cortical.xml",
    "HarvardOxford-Subcortical.xml",
)


def _fetch_url(url: str, dest: Path) -> None:
    import urllib.request

    if dest.exists() and dest.stat().st_size > 0:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(url, timeout=120) as resp, open(tmp, "wb") as fh:
        ctype = resp.headers.get("Content-Type", "")
        if "html" in ctype:
            raise OSError(f"{url} returned HTML ({ctype}), not a data file")
        fh.write(resp.read())
    tmp.rename(dest)


def download_atlas() -> list[str]:
    from nilearn.datasets import fetch_atlas_harvard_oxford

    ATLAS_DIR.mkdir(parents=True, exist_ok=True)
    root = ATLAS_DIR / "fsl" / "data" / "atlases"
    for rel in ATLAS_FILES:
        _fetch_url(FSL_ATLAS_RAW + rel, root / rel)
    out = []
    for name in ATLAS_NAMES:
        atlas = fetch_atlas_harvard_oxford(name, data_dir=str(ATLAS_DIR), verbose=0)
        out.append(str(atlas.filename) if hasattr(atlas, "filename") else name)
    return out


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    print("[download] Neurosynth v7 (abstract terms)...", flush=True)
    ns = download_neurosynth()
    print(json.dumps(ns, indent=1, default=str))
    print("[download] NeuroQuery model...", flush=True)
    print(download_neuroquery())
    print("[download] Harvard-Oxford atlas...", flush=True)
    for f in download_atlas():
        print(f)
    print("[download] done ->", DATA_DIR)


if __name__ == "__main__":
    main()
