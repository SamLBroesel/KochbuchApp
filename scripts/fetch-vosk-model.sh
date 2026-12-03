#!/usr/bin/env bash
# Downloads the small German Vosk model and repackages it as the tar.gz that vosk-browser expects
# (a single top-level folder named "model"). The result is not committed; CI runs this before the build.
set -euo pipefail

MODEL_NAME="vosk-model-small-de-0.15"
MODEL_URL="https://alphacephei.com/vosk/models/${MODEL_NAME}.zip"
TARGET="public/models/vosk-model-small-de.tar.gz"

if [ -f "$TARGET" ]; then
  echo "Model already present: $TARGET"
  exit 0
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

echo "Downloading $MODEL_URL"
curl --fail --location --silent --show-error --output "$WORK_DIR/model.zip" "$MODEL_URL"
unzip -q "$WORK_DIR/model.zip" -d "$WORK_DIR"
mv "$WORK_DIR/$MODEL_NAME" "$WORK_DIR/model"

mkdir -p "$(dirname "$TARGET")"
tar -czf "$TARGET" -C "$WORK_DIR" model
echo "Wrote $TARGET ($(du -h "$TARGET" | cut -f1))"
