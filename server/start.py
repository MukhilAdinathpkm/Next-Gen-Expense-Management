"""
Entry point - run with: python start.py
Starts the FastAPI backend with uvicorn on http://localhost:8000

Ports:
  Backend  -> http://localhost:8000  (this file)
  Frontend -> http://localhost:3000  (run separately: cd ../frontend && npm run dev)

The Vite dev server proxies all /api/* requests to the backend automatically.
"""

import os
import shutil
import socket
import subprocess
import time
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv
import uvicorn

load_dotenv(Path(__file__).resolve().parent / ".env", override=True)

BACKEND_PORT = 8000
FRONTEND_PORT = 3000
MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://localhost:27019")


def _parse_mongo_host_port(uri: str) -> tuple[str, int]:
    """Extract the first host:port pair from a MongoDB URI."""
    parsed = urlparse(uri)
    netloc = parsed.netloc.split("@")[-1] if parsed.netloc else ""
    first_host = netloc.split(",")[0] if netloc else "localhost:27017"

    if ":" in first_host:
        host, port_str = first_host.rsplit(":", 1)
        try:
            return host or "localhost", int(port_str)
        except ValueError:
            return host or "localhost", 27017
    return first_host or "localhost", 27017


def _is_port_open(host: str, port: int, timeout: float = 1.0) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def _start_mongodb_with_docker(repo_root: Path) -> bool:
    commands = [
        ["docker", "compose", "up", "-d", "mongodb"],
        ["docker-compose", "up", "-d", "mongodb"],
    ]

    for cmd in commands:
        if shutil.which(cmd[0]) is None:
            continue
        try:
            result = subprocess.run(
                cmd,
                cwd=repo_root,
                capture_output=True,
                text=True,
                check=False,
            )
        except OSError:
            continue

        if result.returncode == 0:
            print("  MongoDB container started via Docker Compose.")
            return True

    return False


def ensure_mongodb_running() -> None:
    host, port = _parse_mongo_host_port(MONGODB_URI)
    print(f"  Checking MongoDB at {host}:{port} ...")

    if _is_port_open(host, port):
        print("  MongoDB is already running.")
        return

    print("  MongoDB is not reachable. Attempting to start it...")
    repo_root = Path(__file__).resolve().parent.parent
    started = _start_mongodb_with_docker(repo_root)

    if not started:
        print("  Warning: Could not auto-start MongoDB via Docker Compose.")
        print("  Start MongoDB manually, then rerun this command.")
        return

    for _ in range(20):
        if _is_port_open(host, port):
            print("  MongoDB is now reachable.")
            return
        time.sleep(1)

    print("  Warning: MongoDB start was triggered but it is still not reachable.")
    print("  Check Docker status/logs and ensure port mapping matches your .env.")


if __name__ == "__main__":
    print("=" * 50)
    print("  Expense Analytics - Backend")
    print("=" * 50)
    print(f"  API server : http://localhost:{BACKEND_PORT}")
    print(f"  Frontend   : http://localhost:{FRONTEND_PORT}  (start separately)")
    print("  To start frontend: cd ../frontend && npm run dev")
    print("=" * 50)
    ensure_mongodb_running()
    print("=" * 50)
    uvicorn.run(
        "api:app",
        host="0.0.0.0",
        port=BACKEND_PORT,
        reload=True,
        reload_dirs=[str(Path(__file__).resolve().parent)],
    )
