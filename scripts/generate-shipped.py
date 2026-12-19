#!/usr/bin/env python3
"""
Regenerate src/data/shipped.json from src/data/wins.md.

Reads the append-only wins log (format: `- YYYY-MM-DD — <shipped> → <impact>.`)
grouped under `## Week of YYYY-MM-DD` headers, and emits shipped.json with
sequential win-1..win-N ids, inferred repos/spheres, and milestone flags.

Usage:
    pnpm exec python3 scripts/generate-shipped.py   # from repo root
    # or
    python3 scripts/generate-shipped.py
"""

from __future__ import annotations

import json
import re
import sys
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WINS = ROOT / "src/data/wins.md"
OUT = ROOT / "src/data/shipped.json"

# Canonical repo name -> set of surface aliases (backtick-quoted or plain).
# Surface aliases are matched case-insensitively as whole-ish tokens so we can
# attribute each win to the repo(s) it touched.
REPO_ALIASES: dict[str, list[str]] = {
    "Photon": ["photon", "nate/photon", "mde"],
    "Photon Next": ["photon-next", "photon next"],
    "Runestack": ["runestack", "rrom", "ytask", "nate/runestack"],
    "Ratatoskr": ["ratatoskr", "ratatoskrd", "nate/ratatoskr"],
    "Yager": ["yager", "nate/yager"],
    "Heimdall": ["heimdall", "nate/heimdall"],
    "Bifröst": ["bifrost", "bifröst", "nate/bifrost"],
    "Fenrir": ["fenrir", "nate/fenrir"],
    "SPIRE": ["spire", "nate/spire"],
    "Keycloak": ["keycloak", "nate/keycloak"],
    "Kanidm": ["kanidm", "nate/kanidm"],
    "Puter": ["puter", "nate/puter"],
    "Puter Face": ["puter-face", "puter face", "nate/puter-face"],
    "Ravenhelm Renders": ["ravenhelm-renders", "ravenhelm renders", "renders"],
    "Rick and Morty": ["rickandmorty", "rick and morty", "nate/rickandmorty"],
    "EDM": ["edm", "nate/edm"],
    "DIS": ["dis", "domain intelligence schema", "domain intelligence"],
    "EAT": ["eat", "entity-attribute-tag", "nate/eat"],
    "Yggdrasil": ["yggdrasil", "nate/yggdrasil"],
    "Sindri": ["sindri", "nate/sindri"],
    "Got": ["got", "got-sdk-rust", "nate/got"],
    "Qwen3-TTS": ["qwen3-tts", "qwen3 tts", "nate/qwen3-tts"],
    "Rannsaka": ["rannsaka", "nate/rannsaka"],
    "Huginn": ["huginn", "nate/huginn"],
    "Theworkd": ["theworkd", "nate/theworkd"],
    "Ravenhelm Brand": ["ravenhelm-brand", "ravenhelm brand"],
    "Field Notes Substack": ["field-notes-substack", "field notes substack"],
    "Ondevicelas": ["ondevicelas", "nate/ondevicelas"],
    "Gullveig": ["gullveig", "nate/gullveig"],
    "Frigg": ["frigg", "nate/frigg"],
    "Mímir": ["mimir", "mímir", "nate/mimir"],
    "Doomstadt": ["doomstadt", "nate/doomstadt"],
    "Ullr": ["ullr", "nate/ullr"],
    "Vidar": ["vidar", "nate/vidar"],
    "Erwin": ["erwin", "nate/erwin"],
    "Publishing": ["publishing", "nwalker.cc", "nwalker85/nwalker.cc"],
    "Microelectronics": ["microelectronics", "nate/microelectronics"],
    "Transcribe CLI": ["transcribe-cli", "nate/transcribe-cli"],
    "Lightpanda": ["lightpanda", "nate/lightpanda"],
    # Generic infra / platform tokens that appear as repo-ish nouns.
    "k0s": ["k0s"],
    "GOT": ["got"],
}

# sphere keyword -> sphere id. Order matters: first match wins per token.
SPHERE_KEYWORDS: list[tuple[str, str]] = [
    ("identity", ["identity", "spire", "kanidm", "keycloak", "attestation", "federat", "sso", "oauth", "oidc"]),
    ("execution", ["execution", "sindri", "subprocess", "chamber", "sandbox", "wasm", "lease", "fs policy", "fspolicy"]),
    ("platform", ["platform", "k0s", "kubelet", "kubernetes", "cluster", "ci", "runner", "forgejo", "github actions", "docker", "container", "deplo", "infra", "infrastructure", "host", "network", "dns", "tailscale", "headscale", "opnsense", "router", "vlan", "firewall", "certificate", "tls", "mTLS", "mtls", "spiffe", "observability", "monitoring", "heimdall", "clickhouse", "uptime"]),
    ("topology", ["topology", "topology", "graph", "cytoscape", "likec4", "architecture", "diagram", "edge", "node", "mesh", "overlay", "replication", "yggdrasil", "iroh", "quic", "p2p", "peer"]),
    ("voice", ["voice", "tts", "text-to-speech", "audio", "waveform", "spectrogram", "diarization", "vad", "sherpa", "silero", "transcribe", "accent", "palette", "whisper", "piper", "asr", "speech"]),
    ("sensors", ["sensor", "camera", "owl", "frigate", "go2rtc", "noir", "argus", "video", "image", "recording", "motion", "object", "detection"]),
    ("doctrine", ["doctrine", "canon", "rrom", "evidence rail", "governance", "advisor", "admission", "cedar", "openfga", "valkyrie", "forseti", "axiom"]),
]

# Milestone trigger keywords in the shipped text (case-insensitive).
MILESTONE_TRIGGERS = [
    "major release", "major feature release", "released", "launch", "shipping",
    "fixed k0s", "k0s kubelet", "spire", "mTLS", "mtls", "mcp", "standalone mcp",
    "feature database", "export formats", "layout", "seven-layer", "canon vol",
    "evidence rail", "resolved", "dashboard suite", "scheduler",
]


def week_monday(iso_week_label: str) -> str:
    """`## Week of YYYY-MM-DD` -> that date (assumed Monday)."""
    return iso_week_label


def month_of(d: date) -> str:
    return d.strftime("%Y-%m")


def infer_repos(text: str) -> list[str]:
    """Return canonical repo names whose aliases appear in text."""
    found: list[str] = []
    low = text.lower()
    for canon, aliases in REPO_ALIASES.items():
        for alias in aliases:
            a = alias.lower()
            # whole-token-ish match: allow word boundaries or backtick-delimited
            if re.search(r"(?:^|[^a-z0-9_-])" + re.escape(a) + r"(?:$|[^a-z0-9_-])", low):
                found.append(canon)
                break
    # dedupe preserving order
    seen: set[str] = set()
    out: list[str] = []
    for r in found:
        if r not in seen:
            seen.add(r)
            out.append(r)
    return out


def infer_spheres(text: str) -> list[str]:
    low = text.lower()
    found: list[str] = []
    for sphere, kws in SPHERE_KEYWORDS:
        for kw in kws:
            if kw.lower() in low:
                found.append(sphere)
                break
    # default to platform if nothing matched
    if not found:
        found = ["platform"]
    seen: set[str] = set()
    out: list[str] = []
    for s in found:
        if s not in seen:
            seen.add(s)
            out.append(s)
    return out


def is_milestone(shipped: str, impact: str) -> bool:
    combined = (shipped + " " + impact).lower()
    return any(t in combined for t in MILESTONE_TRIGGERS)


def milestone_for(shipped: str, impact: str) -> dict | None:
    if not is_milestone(shipped, impact):
        return None
    combined = (shipped + " " + impact).lower()
    # derive a short title + kind
    kind = "invention"
    for k in ["doctrine", "canon", "evidence rail", "governance", "admission"]:
        if k in combined:
            kind = "doctrine"
            break
    title = shipped.strip()
    if len(title) > 60:
        title = title[:57].rstrip() + "..."
    short = title
    return {
        "title": title,
        "short": short,
        "kind": kind,
    }


ENTRY_RE = re.compile(r"^-\s*(\d{4}-\d{2}-\d{2})\s*—\s*(.+?)\s*→\s*(.+?)\s*\.?\s*$")


def parse_wins(path: Path) -> list[dict]:
    entries: list[dict] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.rstrip()
        em = ENTRY_RE.match(line)
        if not em:
            continue
        d = date.fromisoformat(em.group(1))
        # Week = Monday of the entry's own date (independent of section headers).
        week_monday = d - timedelta(days=d.weekday())
        entries.append({
            "date": d.isoformat(),
            "week": week_monday.isoformat(),
            "month": month_of(d),
            "shipped": em.group(2).strip(),
            "impact": em.group(3).strip(),
            "repos": infer_repos(em.group(2) + " " + em.group(3)),
            "spheres": infer_spheres(em.group(2) + " " + em.group(3)),
            "isMilestone": is_milestone(em.group(2), em.group(3)),
            "milestone": milestone_for(em.group(2), em.group(3)),
        })
    return entries


def main() -> int:
    if not WINS.exists():
        print(f"wins.md not found: {WINS}", file=sys.stderr)
        return 1
    entries = parse_wins(WINS)
    if not entries:
        print("no entries parsed", file=sys.stderr)
        return 1

    out = []
    for i, e in enumerate(entries, start=1):
        milestone = e["milestone"]
        out.append({
            "id": f"win-{i}",
            "date": e["date"],
            "week": e["week"],
            "month": e["month"],
            "shipped": e["shipped"],
            "impact": e["impact"],
            "repos": e["repos"],
            "spheres": e["spheres"],
            "isMilestone": e["isMilestone"],
            "milestones": [milestone] if milestone else [],
            "milestoneTitle": milestone["title"] if milestone else None,
            "milestoneShort": milestone["short"] if milestone else None,
            "milestoneKind": milestone["kind"] if milestone else None,
        })

    OUT.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    weeks = {e["week"] for e in out}
    milestones = sum(1 for e in out if e["isMilestone"])
    print(f"generated {len(out)} entries -> {OUT}")
    print(f"weeks: {len(weeks)}  milestones: {milestones}")
    print(f"date range: {out[0]['date']} .. {out[-1]['date']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
