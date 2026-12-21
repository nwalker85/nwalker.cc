#!/usr/bin/env python3
"""
Build domain heatmap data: assign every repo to a layer + position,
score by real commit activity (from repo-commit-counts.json), output JSON for the UI.

Layers (top to bottom):
  1. Physical / Infrastructure — hardware, hosts, servers
  2. Network / Overlay — Yggdrasil, Tailscale, headscale, Bifröst, Traefik
  3. Identity / Access — SPIRE, Keycloak, Kanidm, OpenFGA, Cedar, OIDC
  4. Platform / Compute — Forgejo, Harbor, k0s, Docker, k3s, runners
  5. Observability / Operations — Heimdall, ClickHouse, Vector, Snotra, uptime
  6. Runtime / Execution — Sindri, Wasm, FS Policy, execution chamber
  7. Application / Product — Photon, Runestack, Yager, Ullr, Vidar, Tyr
  8. Knowledge / Domain — rrom-method, rlom-method, rdom-method, DIS, EAT, Canon
  9. Governance / Policy — ADR, evidence rail, Valkyrie, Forseti, admission

Score = commits in the last 365 days (GitHub API, mirrored repos deduped).
Output: src/data/domain-heatmap.json
"""

from __future__ import annotations

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REPO_COUNTS = ROOT / "src/data/repo-commit-counts.json"
OUT = ROOT / "src/data/domain-heatmap.json"

# Canonical repo -> layer id + display label + optional subgroup
# These are the structural positions — every entry appears in the heatmap
# even with 0 commits.
LAYER_MAP: dict[str, dict] = {
    # --- Layer 1: Physical / Infrastructure ---
    "k0s": {"layer": 1, "label": "k0s", "group": "compute"},
    "hrafngud": {"layer": 1, "label": "hrafngud", "group": "hosts"},
    "odin": {"layer": 1, "label": "odin", "group": "hosts"},
    "fenrir": {"layer": 1, "label": "fenrir", "group": "hosts"},
    "skoll": {"layer": 1, "label": "skoll", "group": "hosts"},
    "grani": {"layer": 1, "label": "grani", "group": "hosts"},
    "vakr": {"layer": 1, "label": "vakr", "group": "hosts"},
    "tyr": {"layer": 1, "label": "tyr", "group": "hosts"},
    "sleipner": {"layer": 1, "label": "sleipner", "group": "hosts"},
    "eikthyrnir": {"layer": 1, "label": "eikthyrnir", "group": "hosts"},
    "modi": {"layer": 1, "label": "modi (OPNsense)", "group": "network"},
    "opal": {"layer": 1, "label": "opal (GL-SFT1200)", "group": "network"},
    "flint3": {"layer": 1, "label": "flint3 (GL-Flint3)", "group": "network"},
    "rabbit": {"layer": 1, "label": "rabbit (GL-AXT1800)", "group": "network"},
    "shadow": {"layer": 1, "label": "shadow (AR300M)", "group": "network"},
    "hap-ap2": {"layer": 1, "label": "hAP ac2", "group": "network"},
    "css326-sw": {"layer": 1, "label": "sw-core (CSS326)", "group": "network"},
    "crs310-sw": {"layer": 1, "label": "crs310-sw", "group": "network"},
    "tl-sg108e": {"layer": 1, "label": "TL-SG108E", "group": "network"},
    "pikvm": {"layer": 1, "label": "PiKVM", "group": "hardware"},
    "gps-time": {"layer": 1, "label": "gps-time (Orange Pi)", "group": "hardware"},
    "shade": {"layer": 1, "label": "shade (Orange Pi)", "group": "hardware"},
    "owl-noir": {"layer": 1, "label": "owl-noir (Pi Zero)", "group": "sensors"},
    "owl-noir-duo": {"layer": 1, "label": "owl-noir-duo", "group": "sensors"},
    "andi vari": {"layer": 1, "label": "andvari (DS225+)", "group": "storage"},
    "odinos": {"layer": 1, "label": "odinos", "group": "hosts"},
    # --- Layer 2: Network / Overlay ---
    "Yggdrasil": {"layer": 2, "label": "Yggdrasil", "group": "overlay"},
    "Bifröst": {"layer": 2, "label": "Bifröst", "group": "overlay"},
    "Traefik": {"layer": 2, "label": "Traefik", "group": "ingress"},
    "Unbound": {"layer": 2, "label": "Unbound", "group": "dns"},
    "headscale": {"layer": 2, "label": "headscale", "group": "overlay"},
    "Tailscale": {"layer": 2, "label": "Tailscale", "group": "overlay"},
    "gullveig": {"layer": 2, "label": "Gullveig", "group": "observability"},
    # --- Layer 3: Identity / Access ---
    "SPIRE": {"layer": 3, "label": "SPIRE", "group": "identity"},
    "Keycloak": {"layer": 3, "label": "Keycloak", "group": "identity"},
    "Kanidm": {"layer": 3, "label": "Kanidm", "group": "identity"},
    "Zitadel": {"layer": 3, "label": "Zitadel", "group": "identity"},
    "OpenFGA": {"layer": 3, "label": "OpenFGA", "group": "authorization"},
    "Cedar": {"layer": 3, "label": "Cedar", "group": "authorization"},
    "Valkyrie": {"layer": 3, "label": "Valkyrie", "group": "governance"},
    "Forseti": {"layer": 3, "label": "Forseti", "group": "governance"},
    "Erwin": {"layer": 3, "label": "Erwin", "group": "identity"},
    # --- Layer 4: Platform / Compute ---
    "Forgejo": {"layer": 4, "label": "Forgejo", "group": "git"},
    "Harbor": {"layer": 4, "label": "Harbor", "group": "registry"},
    "Docker": {"layer": 4, "label": "Docker", "group": "container"},
    "k3s": {"layer": 4, "label": "k3s", "group": "kubernetes"},
    "Norns": {"layer": 4, "label": "Norns (K3s)", "group": "kubernetes"},
    "Argo CD": {"layer": 4, "label": "Argo CD", "group": "gitops"},
    "Runner": {"layer": 4, "label": "forgejo-runner", "group": "ci"},
    "token-forge": {"layer": 4, "label": "Token Forge", "group": "git"},
    "homebrew-tools": {"layer": 4, "label": "Homebrew Tools", "group": "ci"},
    # --- Layer 5: Observability / Operations ---
    "Heimdall": {"layer": 5, "label": "Heimdall", "group": "observability"},
    "ClickHouse": {"layer": 5, "label": "ClickHouse", "group": "analytics"},
    "Vector": {"layer": 5, "label": "Vector", "group": "telemetry"},
    "Snotra": {"layer": 5, "label": "Snotra", "group": "review"},
    "Mimir": {"layer": 5, "label": "Mimir", "group": "observability"},
    "Loki": {"layer": 5, "label": "Loki", "group": "logs"},
    "Grafana": {"layer": 5, "label": "Grafana", "group": "dashboards"},
    "noise-watch": {"layer": 5, "label": "Noise Watch", "group": "observability"},
    "mcp-outline": {"layer": 5, "label": "MCP Outline", "group": "observability"},
    "machine-doctor": {"layer": 5, "label": "Machine Doctor", "group": "observability"},
    "cc-monitor": {"layer": 5, "label": "CC Monitor", "group": "observability"},
    # --- Layer 6: Runtime / Execution ---
    "Sindri": {"layer": 6, "label": "Sindri", "group": "execution"},
    "Got": {"layer": 6, "label": "GOT", "group": "tracing"},
    "Wasm": {"layer": 6, "label": "Wasm", "group": "sandbox"},
    "FS Policy": {"layer": 6, "label": "FS Policy", "group": "sandbox"},
    "unmute-mlx-bridge": {"layer": 6, "label": "Unmute MLX Bridge", "group": "runtime"},
    "dex-mcp": {"layer": 6, "label": "DEX MCP", "group": "runtime"},
    # --- Layer 7: Application / Product ---
    "Photon": {"layer": 7, "label": "Photon", "group": "editor"},
    "Photon Next": {"layer": 7, "label": "Photon Next", "group": "editor"},
    "Runestack": {"layer": 7, "label": "Runestack", "group": "runtime"},
    "Yager": {"layer": 7, "label": "Yager", "group": "runtime"},
    "Ullr": {"layer": 7, "label": "Ullr", "group": "cli"},
    "Vidar": {"layer": 7, "label": "Vidar", "group": "api"},
    "Tyr": {"layer": 7, "label": "Tyr", "group": "audit"},
    "Ratatoskr": {"layer": 7, "label": "Ratatoskr", "group": "messaging"},
    "Huginn": {"layer": 7, "label": "Huginn", "group": "messaging"},
    "Mímir": {"layer": 7, "label": "Mímir", "group": "knowledge"},
    "Puter": {"layer": 7, "label": "Puter", "group": "desktop"},
    "nwalker.cc": {"layer": 7, "label": "nwalker.cc", "group": "editor"},
    "ultradex": {"layer": 7, "label": "Ultradex", "group": "editor"},
    "agentropy": {"layer": 7, "label": "Agentropy", "group": "runtime"},
    "works": {"layer": 7, "label": "Works", "group": "editor"},
    "resume": {"layer": 7, "label": "Résumé", "group": "editor"},
    "agentfoundry": {"layer": 7, "label": "Agent Foundry", "group": "runtime"},
    "kvasir": {"layer": 7, "label": "Kvasir", "group": "runtime"},
    "ravenhelm-ai-site": {"layer": 7, "label": "Ravenhelm AI Site", "group": "editor"},
    "ravenhelm-co-site": {"layer": 7, "label": "Ravenhelm Co Site", "group": "editor"},
    "ravenhelm-ai-published": {"layer": 7, "label": "Ravenhelm AI Published", "group": "editor"},
    "nwalker-cc-published": {"layer": 7, "label": "nwalker.cc Published", "group": "editor"},
    "runestack-ai-site": {"layer": 7, "label": "Runestack AI Site", "group": "editor"},
    "FreeTakServer": {"layer": 7, "label": "FreeTakServer", "group": "editor"},
    "FreeTakServer-UI": {"layer": 7, "label": "FreeTakServer UI", "group": "editor"},
    "voicebox": {"layer": 7, "label": "Voicebox", "group": "messaging"},
    # --- Layer 8: Knowledge / Domain ---
    "rrom-method": {"layer": 8, "label": "RROM (Book III)", "group": "method"},
    "rlom-method": {"layer": 8, "label": "RLOM (Book I)", "group": "method"},
    "rdom-method": {"layer": 8, "label": "RDOM (Book II)", "group": "method"},
    "DIS": {"layer": 8, "label": "DIS (Domain Intelligence)", "group": "schema"},
    "EAT": {"layer": 8, "label": "EAT (Entity-Attribute-Tag)", "group": "schema"},
    "Canon": {"layer": 8, "label": "Sovereign Canon", "group": "knowledge"},
    "Idunn": {"layer": 8, "label": "Idunn (legacy)", "group": "knowledge"},
    "MDE": {"layer": 8, "label": "MDE (legacy)", "group": "knowledge"},
    "domainintelligenceschema": {"layer": 8, "label": "DIS Schema", "group": "schema"},
    "human-message-schema": {"layer": 8, "label": "Human Message Schema", "group": "schema"},
    "dt": {"layer": 8, "label": "DT", "group": "knowledge"},
    "spec": {"layer": 8, "label": "EPAS Spec", "group": "schema"},
    # --- Layer 9: Governance / Policy ---
    "ADR": {"layer": 9, "label": "ADRs", "group": "governance"},
    "Evidence Rail": {"layer": 9, "label": "Evidence Rail", "group": "governance"},
    "Valkyrie": {"layer": 9, "label": "Valkyrie", "group": "admission"},
    "Forseti": {"layer": 9, "label": "Forseti", "group": "admission"},
    "OpenFGA+Cedar": {"layer": 9, "label": "OpenFGA + Cedar", "group": "authorization"},
    "Varar": {"layer": 9, "label": "Varar Gate", "group": "admission"},
    "Axiom Seven": {"layer": 9, "label": "Axiom Seven", "group": "governance"},
    "wins": {"layer": 9, "label": "Wins Ledger", "group": "governance"},
}

LAYER_NAMES = {
    1: "Physical / Infrastructure",
    2: "Network / Overlay",
    3: "Identity / Access",
    4: "Platform / Compute",
    5: "Observability / Operations",
    6: "Runtime / Execution",
    7: "Application / Product",
    8: "Knowledge / Domain",
    9: "Governance / Policy",
}

LAYER_KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9]


def short_name(full_name: str) -> str:
    """Strip owner prefix: nwalker85/heimdall -> heimdall"""
    return full_name.split("/")[-1]


def main() -> int:
    with open(REPO_COUNTS) as f:
        counts_data = json.load(f)

    # Build lookup: short name (lowercased) -> commit count
    count_by_short: dict[str, int] = {}
    for entry in counts_data["repos"]:
        full = entry["full"]
        count = entry["count"]
        short = short_name(full).lower()
        count_by_short[short] = count_by_short.get(short, 0) + count

    total_commits = counts_data["totalCommits"]
    active_repos = counts_data["activeRepos"]

    # Score every layer-map entry by matching short name
    scored: dict[str, int] = {}
    for name in LAYER_MAP:
        scored[name] = count_by_short.get(name.lower(), 0)

    max_score = max(scored.values()) if scored else 1

    # Build layers
    layers = []
    for lid in LAYER_KEYS:
        layer_repos = []
        for name, info in LAYER_MAP.items():
            if info["layer"] == lid:
                score = scored.get(name, 0)
                size = 1 + (score / max_score) * 99 if max_score > 0 else 1
                layer_repos.append({
                    "name": name,
                    "label": info["label"],
                    "group": info["group"],
                    "score": score,
                    "size": round(size, 1),
                    "hasRepo": score > 0,
                })
        layer_repos.sort(key=lambda r: (-r["score"], r["label"]))
        layers.append({
            "layer": lid,
            "name": LAYER_NAMES[lid],
            "repos": layer_repos,
        })

    output = {
        "layers": layers,
        "totalRepos": len(LAYER_MAP),
        "maxScore": max_score,
        "totalCommits": total_commits,
        "activeRepos": active_repos,
        "source": "GitHub commit API (last 365 days)",
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUT}")
    print(f"Total commits: {total_commits}, active repos: {active_repos}")
    print(f"Layers: {len(layers)}, repos with activity: {sum(1 for s in scored.values() if s > 0)}")
    for lid in LAYER_KEYS:
        layer = next(l for l in layers if l["layer"] == lid)
        active = [r for r in layer["repos"] if r["score"] > 0]
        print(f"  L{lid} {layer['name']}: {len(active)} active repos")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
