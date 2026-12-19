#!/usr/bin/env python3
"""Read-only Supabase keep-alive ping.

Sends a real REST API GET request to the public categories table.
Uses only SUPABASE_URL and SUPABASE_ANON_KEY from environment variables.
Never uses or references a service_role key.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request


def main() -> int:
    supabase_url = os.environ.get("SUPABASE_URL", "").strip()
    anon_key = os.environ.get("SUPABASE_ANON_KEY", "").strip()

    missing = []
    if not supabase_url:
        missing.append("SUPABASE_URL")
    if not anon_key:
        missing.append("SUPABASE_ANON_KEY")
    if missing:
        print(f"Missing required environment variable(s): {', '.join(missing)}", file=sys.stderr)
        return 1

    # Read-only request to existing public table. Limit keeps response small.
    endpoint = supabase_url.rstrip("/") + "/rest/v1/categories?select=id&limit=1"
    request = urllib.request.Request(
        endpoint,
        method="GET",
        headers={
            "apikey": anon_key,
            "Authorization": f"Bearer {anon_key}",
            "Accept": "application/json",
        },
    )

    timeout_seconds = 15
    try:
        with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
            status = response.status
            body = response.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        print(f"Supabase keep-alive failed: HTTP {exc.code} {exc.reason}", file=sys.stderr)
        if detail:
            print(detail[:500], file=sys.stderr)
        return 1
    except urllib.error.URLError as exc:
        print(f"Supabase keep-alive failed: network error: {exc.reason}", file=sys.stderr)
        return 1
    except TimeoutError:
        print(f"Supabase keep-alive failed: request timed out after {timeout_seconds}s", file=sys.stderr)
        return 1
    except Exception as exc:  # noqa: BLE001 - surface unexpected errors clearly in CI
        print(f"Supabase keep-alive failed: {exc}", file=sys.stderr)
        return 1

    if status != 200:
        print(f"Supabase keep-alive failed: unexpected status {status}", file=sys.stderr)
        return 1

    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        print("Supabase keep-alive failed: response was not valid JSON", file=sys.stderr)
        return 1

    if not isinstance(data, list):
        print("Supabase keep-alive failed: unexpected response shape", file=sys.stderr)
        return 1

    print(f"Supabase keep-alive OK: HTTP {status}, categories rows returned={len(data)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
