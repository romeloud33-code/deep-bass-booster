#!/bin/bash
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="${SCRIPT_DIR}/web"
PORT=8090

echo "🌐 Starting DeepBass Studio Web Server at http://localhost:${PORT}..."
open "http://localhost:${PORT}" 2>/dev/null || true
cd "${WEB_DIR}" && python3 -m http.server ${PORT}
