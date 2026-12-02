"""Check the shipped Cadence bundles/resources and extract them for the Playwright driver."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[4]
APP = ROOT / "apps/vscode-extension"
CORE = ROOT / "packages/core"
BUNDLES = ["dist/extension.js", "dist/webview.js"]
DICTIONARY = "resources/cadence/pronunciations.v2.tsv.gz"
NOTICES = ["resources/cadence/" + name + ".LICENSE" for name in (
    "cmu-pronouncing-dictionary", "cmudict", "syllable"
)]
HELP = ["resources/help/" + name for name in (
    "sidebar-tools.md", "workshop.md", "index.json", "settings.md", "commands.md", "overview.md"
)]
PROMPTS = ["resources/system-prompts/cadence-listen/" + name for name in (
    "00-cadence-listen.md", "10-example.md"
)]


def verify(package, destination):
    manifest = {}
    with ZipFile(package) as archive:
        names = set(archive.namelist())
        for relative in [*BUNDLES, DICTIONARY, *NOTICES, *HELP, *PROMPTS]:
            member = "extension/" + relative
            if member not in names:
                raise ValueError("VSIX is missing " + member)
            data = archive.read(member)
            if not data or data != (APP / relative).read_bytes():
                raise ValueError("Packaged bytes differ from the production build for " + relative)
            if relative in HELP + PROMPTS and data != (CORE / relative).read_bytes():
                raise ValueError("Staged resource differs from its source for " + relative)
            if relative in NOTICES and len(data.splitlines()) < 5:
                raise ValueError("Incomplete redistribution notice " + relative)
            manifest[member] = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
            target = destination / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("vsix", type=Path)
    parser.add_argument("destination", type=Path, help="temporary directory for verified package members")
    args = parser.parse_args()
    print(json.dumps(verify(args.vsix, args.destination), indent=2))
