"""Web server entry point serving the DaoPiano REST API and SPA frontend."""

from __future__ import annotations

import argparse
import os
import sys
import threading
import webbrowser
from pathlib import Path

import uvicorn

PROJECT_ROOT = Path(__file__).resolve().parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.api.app import create_api_app


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """Parse command-line options for the DaoPiano web server."""
    default_host = os.environ.get(
        "HOST", "0.0.0.0" if "PORT" in os.environ else "127.0.0.1"
    )
    default_port = int(os.environ.get("PORT", "8000"))

    parser = argparse.ArgumentParser(description="DaoPiano Studio Manager Web Server")
    parser.add_argument(
        "--host",
        default=default_host,
        help=f"Host address (default: {default_host})",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=default_port,
        help=f"Port number (default: {default_port})",
    )
    parser.add_argument(
        "--no-browser",
        action="store_true",
        help="Do not automatically open the web browser on startup",
    )
    parser.add_argument(
        "--data-dir",
        default=os.environ.get("DAO_PIANO_DATA_DIR"),
        help="Optional path to JSON data directory",
    )
    parser.add_argument(
        "--backup-dir",
        default=os.environ.get("DAO_PIANO_BACKUP_DIR"),
        help="Optional path to backups directory",
    )
    return parser.parse_args(argv)


def main() -> None:
    """Start the uvicorn server for DaoPiano."""
    args = parse_args()
    app = create_api_app(data_dir=args.data_dir, backup_dir=args.backup_dir)

    disable_browser = args.no_browser or any(
        key in os.environ for key in ("PORT", "RENDER", "RAILWAY_ENVIRONMENT")
    )
    if not disable_browser:
        url = f"http://{args.host}:{args.port}"
        timer = threading.Timer(1.0, lambda: webbrowser.open(url))
        timer.daemon = True
        timer.start()

    uvicorn.run(app, host=args.host, port=args.port, log_level="info")


if __name__ == "__main__":
    main()
