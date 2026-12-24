#!/bin/sh
# Install or update the mods in this repo. Existing copies are backed up first.
set -eu
src=$(cd "$(dirname "$0")" && pwd)
app=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
[ -d "$app" ] || { echo "Herdr App folder not found: $app (install and open Herdr App first)" >&2; exit 1; }
backup=$app/mods-backup/$(date +%Y%m%d-%H%M%S)
for dir in "$src"/*/mods/*/; do
  name=$(basename "$dir")
  dest=$app/mods/$name
  if [ -d "$dest" ]; then
    mkdir -p "$backup"
    cp -R "$dest" "$backup/$name"
    echo "Backed up $name to $backup"
  fi
  mkdir -p "$dest"
  cp "$dir"* "$dest/"
  echo "Installed $name"
done
