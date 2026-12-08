#!/bin/sh
# Chrome's native messaging host: answers the extension with the GitHub CLI's token for github.com.
# Chrome starts it per message and reads one reply: a 4-byte little-endian length, then that many bytes of JSON.
# The request is never read: there is one question, and reading stdin would wait on a pipe Chrome keeps open.

# Browsers start hosts with a bare PATH: add where gh is usually installed.
PATH="/opt/homebrew/bin:/usr/local/bin:/home/linuxbrew/.linuxbrew/bin:$HOME/.local/bin:$HOME/bin:$PATH"

if token=$(gh auth token --hostname github.com 2>/dev/null) && [ -n "$token" ]; then
  body="{\"token\":\"$token\"}"
else
  body='{"error":"the GitHub CLI is not installed or not signed in: run gh auth login"}'
fi

n=${#body}
printf "$(printf '\\%03o\\%03o\\%03o\\%03o' $((n & 255)) $((n >> 8 & 255)) $((n >> 16 & 255)) $((n >> 24 & 255)))"
printf '%s' "$body"
