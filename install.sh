#!/bin/sh
# Installs aigh, or updates it: downloads the latest release and lets it use your GitHub CLI login.
#
#   gh api repos/asafkorem/aigh/contents/install.sh -H 'Accept: application/vnd.github.raw' | sh
#
# --from DIR      use a local build instead of the release (`pnpm build` makes dist/)
# --profile DIR   connect only that browser profile, and open nothing (the snapshot script's run)
set -eu

REPO=asafkorem/aigh
# Fixed by the "key" in static/manifest.json.
EXTENSION_ID=pneflphjbkdaogclkkepaaimjkgggcdh
HOST=com.aigh.gh

from=""
profile=""
while [ $# -gt 0 ]; do
  case "$1" in
    --from) from=$2; shift 2 ;;
    --profile) profile=$2; shift 2 ;;
    *) echo "aigh: unknown option $1" >&2; exit 1 ;;
  esac
done

command -v gh >/dev/null 2>&1 || { echo "aigh needs the GitHub CLI: https://cli.github.com" >&2; exit 1; }
gh auth token --hostname github.com >/dev/null 2>&1 || { echo "aigh: sign in to the GitHub CLI first: gh auth login" >&2; exit 1; }

if [ -n "$from" ]; then
  extension=$(cd "$from" && pwd)
else
  extension="$HOME/.aigh/extension"
  download=$(mktemp -d)
  gh release download --repo "$REPO" --pattern aigh.zip --dir "$download"
  rm -rf "$extension"
  mkdir -p "$extension"
  unzip -q "$download/aigh.zip" -d "$extension"
  rm -rf "$download"
fi
chmod +x "$extension/host/gh-token.sh"

host_manifest() {
  mkdir -p "$1/NativeMessagingHosts"
  cat >"$1/NativeMessagingHosts/$HOST.json" <<EOF
{
  "name": "$HOST",
  "description": "aigh: the GitHub CLI token for github.com",
  "path": "$extension/host/gh-token.sh",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://$EXTENSION_ID/"]
}
EOF
}

if [ -n "$profile" ]; then
  host_manifest "$profile"
  exit 0
fi

case "$(uname)" in
  Darwin) base="$HOME/Library/Application Support"; browsers="Google/Chrome:Google/Chrome Beta:Google/Chrome Canary:Chromium:BraveSoftware/Brave-Browser:Microsoft Edge:Arc/User Data" ;;
  *) base="${XDG_CONFIG_HOME:-$HOME/.config}"; browsers="google-chrome:google-chrome-beta:chromium:BraveSoftware/Brave-Browser:microsoft-edge" ;;
esac
connected=0
IFS=:
for browser in $browsers; do
  if [ -d "$base/$browser" ]; then
    host_manifest "$base/$browser"
    connected=$((connected + 1))
  fi
done
unset IFS
[ "$connected" -gt 0 ] || { echo "aigh: found no Chrome, Chromium, Brave, Edge or Arc to connect." >&2; exit 1; }

if [ "$(uname)" = Darwin ]; then
  printf '%s' "$extension" | pbcopy
  open -a "Google Chrome" "chrome://extensions/" 2>/dev/null || true
  open -R "$extension"
fi

cat <<EOF

aigh is installed in $extension and connected to your GitHub CLI login.

First time? One step in Chrome, on the extensions page:
  turn on Developer mode (top right), then drag the "extension" folder from Finder onto the page.
  (Or click Load unpacked and pick it: its path is on your clipboard.)

Updating? Click the reload icon on aigh's card in chrome://extensions.
EOF
