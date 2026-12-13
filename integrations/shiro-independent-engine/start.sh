#!/bin/sh
set -eu
# Never start a public inference service without an owner-controlled secret.
if [ "${#LLAMA_API_KEY}" -lt 32 ]; then
  echo "Set LLAMA_API_KEY to a random secret of at least 32 characters." >&2
  exit 1
fi
case "$LLAMA_API_KEY" in
  *[!a-zA-Z0-9_-]*) echo "Use an alphanumeric/base64url API key." >&2; exit 1;;
esac
model="${SHIRO_MODEL:-Qwen/Qwen2.5-1.5B-Instruct-GGUF:Q4_K_M}"
ctx="${SHIRO_CONTEXT:-8192}"
threads="${SHIRO_THREADS:-2}"
port="${PORT:-7860}"
for value in "$ctx" "$threads" "$port"; do
  case "$value" in ''|*[!0-9]*) echo "Invalid numeric configuration." >&2; exit 1;; esac
done
[ "$ctx" -ge 2048 ] && [ "$ctx" -le 32768 ] || exit 1
[ "$threads" -ge 1 ] && [ "$threads" -le 64 ] || exit 1
[ "$port" -ge 1024 ] && [ "$port" -le 65535 ] || exit 1
# Model selection is owner configuration, never supplied by API callers.
exec /app/llama-server --hf-repo "$model" --alias shiro-independent \
  --host 0.0.0.0 --port "$port" --ctx-size "$ctx" --threads "$threads" \
  --parallel 1 --n-predict 6000 --timeout 180 --no-webui --no-slots --no-cache-prompt
