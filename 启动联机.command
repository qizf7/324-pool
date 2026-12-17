#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ -s .runtime/url && -s .runtime/port ]] && curl -fsS --max-time 3 "http://127.0.0.1:$(cat .runtime/port)/" | grep '324台球' >/dev/null; then
  echo "当前试玩网址 $(cat .runtime/url)"
  exit 0
fi
if ! command -v bun >/dev/null; then
  echo "请先安装 Bun"
  exit 1
fi
if [[ ! -x .tools/cloudflared ]] && ! command -v cloudflared >/dev/null; then
  mkdir -p .tools
  curl -fsSL --retry 2 https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/cloudflared-darwin-arm64.tgz -o .tools/cloudflared.tgz
  echo '898c3fbb9660b56c1badc03e9cb978e9c503c206dc9ce611126da681de726d60  .tools/cloudflared.tgz' | shasum -a 256 -c -
  tar -xzf .tools/cloudflared.tgz -C .tools cloudflared
fi
bun build.js
exec bun server/public.js --fallback "$@"
