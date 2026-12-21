#!/usr/bin/env python3
"""
Reconcile repos across Forgejo (hrafngud) and GitHub (nwalker85).

Outputs src/data/repos.json — a canonical, deduplicated repo inventory that
accounts for mirrors (same repo on both platforms counted once).

Usage:
    # Locally (SSH to hrafngud for Forgejo, GitHub API for GitHub):
    python3 scripts/reconcile-repos.py --forgejo-host hrafngud --github-user nwalker85

    # Output written to src/data/repos.json
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import urllib.request
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = ROOT / "src/data/repos.json"

# GitHub repos that are mirrors of Forgejo repos (exact name match).
# When a repo exists on both platforms, Forgejo is the source of truth.
MIRROR_NAMES = {
    "homebrew-tools",
    "mcp-outline",
    "noise-watch",
    "ultradex",
    "unmute-mlx-bridge",
}


def fetch_github_repos(user: str, token: str | None = None) -> list[str]:
    """Fetch all repo names for a GitHub user via the API."""
    names: list[str] = []
    page = 1
    headers = {"Accept": "application/vnd.github+json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    while True:
        url = (
            f"https://api.github.com/users/{user}/repos"
            f"?per_page=100&page={page}&type=all&sort=full_name"
        )
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=30) as resp:
            repos = json.load(resp)
        if not repos:
            break
        names.extend(r["name"] for r in repos)
        # Check for next page
        link = resp.headers.get("Link", "")
        if 'rel="next"' not in link:
            break
        page += 1

    return sorted(set(names))


def fetch_forgejo_repos(host: str, user: str = "nate") -> list[str]:
    """List Forgejo repos by SSHing to hrafngud and reading the filesystem."""
    cmd = [
        "ssh",
        f"ravenmask@{host}",
        f"ls /home/ravenmask/services/forgejo/data/git/repositories/{user}/ 2>/dev/null",
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if result.returncode != 0:
        print(f"Forgejo SSH failed: {result.stderr}", file=sys.stderr)
        return []

    names: list[str] = []
    for line in result.stdout.splitlines():
        line = line.strip()
        if line.endswith(".git"):
            names.append(line[:-4])  # strip .git suffix
    return sorted(set(names))


def reconcile(
    forgejo_repos: list[str], github_repos: list[str]
) -> dict[str, Any]:
    """Merge Forgejo + GitHub repos, deduping mirrors by exact name match."""
    fj_set = set(forgejo_repos)
    gh_set = set(github_repos)

    mirrors = fj_set & gh_set
    fj_only = fj_set - gh_set
    gh_only = gh_set - fj_set

    all_repos = sorted(fj_only | gh_only | mirrors)

    return {
        "total": len(all_repos),
        "forgejo_total": len(forgejo_repos),
        "github_total": len(github_repos),
        "mirrors": len(mirrors),
        "forgejo_only": len(fj_only),
        "github_only": len(gh_only),
        "mirror_names": sorted(mirrors),
        "repos": all_repos,
        "source": {
            "forgejo": "hrafngud.ravenmask.net (nate namespace)",
            "github": "github.com/nwalker85",
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Reconcile Forgejo + GitHub repos")
    parser.add_argument(
        "--forgejo-host", default="hrafngud.ravenmask.net",
        help="Forgejo host (SSH target)",
    )
    parser.add_argument(
        "--github-user", default="nwalker85",
        help="GitHub username",
    )
    parser.add_argument(
        "--github-token", default=None,
        help="GitHub PAT (optional, for higher rate limits / private repos)",
    )
    args = parser.parse_args()

    print("Fetching Forgejo repos...")
    forgejo_repos = fetch_forgejo_repos(args.forgejo_host)
    print(f"  Forgejo: {len(forgejo_repos)} repos")

    print("Fetching GitHub repos...")
    github_repos = fetch_github_repos(args.github_user, args.github_token)
    print(f"  GitHub: {len(github_repos)} repos")

    result = reconcile(forgejo_repos, github_repos)
    print(f"\nReconciled: {result['total']} unique repos")
    print(f"  Forgejo only: {result['forgejo_only']}")
    print(f"  GitHub only: {result['github_only']}")
    print(f"  Mirrors (deduped): {result['mirrors']}")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Written to {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
