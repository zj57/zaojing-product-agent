#!/bin/zsh
set -e
cd -- "${0:A:h}"
if command -v node >/dev/null 2>&1; then
  node server.mjs
elif [[ -x /Applications/ChatGPT.app/Contents/Resources/node ]]; then
  /Applications/ChatGPT.app/Contents/Resources/node server.mjs
elif [[ -x /Applications/Codex.app/Contents/Resources/node ]]; then
  /Applications/Codex.app/Contents/Resources/node server.mjs
else
  print '请先安装 Node.js 22 或更新版本，然后重新运行。'
  read -k 1 '?按任意键关闭'
fi
