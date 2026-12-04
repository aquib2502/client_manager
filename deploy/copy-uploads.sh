#!/bin/sh
# Copies uploaded photos and documents to the backup folder; run by crm-uploads-backup on deploy.
# Only adds files that are not there yet (upload names are never reused). Never deletes.
set -eu
cd "${1:-/uploads}"
dest="${2:-/backup}"
find . -type f | while IFS= read -r f; do
  [ -e "$dest/$f" ] && continue
  mkdir -p "$dest/$(dirname "$f")"
  # Copy under another name first, so an interrupted copy is not taken for a finished one.
  cp -p "$f" "$dest/$f.part"
  mv "$dest/$f.part" "$dest/$f"
done
echo "backup holds $(find "$dest" -type f | wc -l) files, source has $(find . -type f | wc -l)"
