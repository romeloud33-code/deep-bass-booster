#!/bin/bash
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_PATH="${SCRIPT_DIR}/DeepBassStudio.app"

if [ ! -d "$APP_PATH" ]; then
    echo "⚙️ Building DeepBass Studio application first..."
    "${SCRIPT_DIR}/build_app.sh"
fi

echo "🚀 Launching DeepBass Studio Native macOS App..."
open "$APP_PATH"
