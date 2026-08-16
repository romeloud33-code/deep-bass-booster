#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo "🔨 Building DeepBass Studio for macOS..."

# 1. Compile CLI Tool
echo "  [1/3] Compiling deepbass-cli binary..."
clang -fobjc-arc -O3 \
  -framework Foundation \
  -framework AVFoundation \
  -framework AudioToolbox \
  "${SCRIPT_DIR}/deepbass_cli.m" \
  -o "${SCRIPT_DIR}/deepbass-cli"

chmod +x "${SCRIPT_DIR}/deepbass-cli"
echo "  ✓ deepbass-cli compiled successfully."

# 2. Construct macOS App Bundle
APP_NAME="DeepBassStudio.app"
APP_DIR="${SCRIPT_DIR}/${APP_NAME}"
CONTENTS_DIR="${APP_DIR}/Contents"
MACOS_DIR="${CONTENTS_DIR}/MacOS"
RESOURCES_DIR="${CONTENTS_DIR}/Resources"

echo "  [2/3] Constructing ${APP_NAME} structure..."
rm -rf "${APP_DIR}"
mkdir -p "${MACOS_DIR}"
mkdir -p "${RESOURCES_DIR}/web"

# Copy Info.plist
cp "${SCRIPT_DIR}/Info.plist" "${CONTENTS_DIR}/Info.plist"

# Copy Web Studio assets into bundle
cp -R "${ROOT_DIR}/web/"* "${RESOURCES_DIR}/web/"

# 3. Compile Native Cocoa/WebKit Executable
echo "  [3/3] Compiling DeepBassStudio native Cocoa app..."
clang -fobjc-arc -O3 \
  -framework Cocoa \
  -framework WebKit \
  -framework AVFoundation \
  "${SCRIPT_DIR}/main.m" \
  -o "${MACOS_DIR}/DeepBassStudio"

chmod +x "${MACOS_DIR}/DeepBassStudio"

echo "🎉 DeepBass Studio build complete!"
echo "   • Native App Bundle: ${APP_DIR}"
echo "   • Native CLI Tool:   ${SCRIPT_DIR}/deepbass-cli"
