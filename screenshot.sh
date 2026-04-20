#!/bin/bash

SCRIPT_DIR="$(dirname "$0")"
PROPS="$SCRIPT_DIR/miniapp.properties"

# 读取 miniapp.properties
CLI=$(grep '^CLI=' "$PROPS" | cut -d'=' -f2-)
PROJECT=$(grep '^PROJECT=' "$PROPS" | cut -d'=' -f2-)
AUTO_PORT=$(grep '^AUTO_PORT=' "$PROPS" | cut -d'=' -f2-)
AUTO_PORT=${AUTO_PORT:-9420}
OUTPUT_PREFIX="${1:-output}"

if ! powershell -Command "Test-NetConnection -ComputerName localhost -Port $AUTO_PORT -InformationLevel Quiet 2>\$null" | grep -qi "true"; then
  echo "开启自动化..."
  "$CLI" auto --project "$PROJECT" --auto-port $AUTO_PORT &
  echo "等待自动化端口就绪..."
  for i in $(seq 1 30); do
    sleep 1
    if powershell -Command "Test-NetConnection -ComputerName localhost -Port $AUTO_PORT -InformationLevel Quiet 2>\$null" | grep -qi "true"; then
      echo "端口已就绪（${i}秒）"
      break
    fi
    echo "等待中... ${i}s"
  done
else
  echo "自动化端口已就绪，跳过启动"
fi

echo "执行截图..."
node "$SCRIPT_DIR/screenshot.js" $AUTO_PORT "$OUTPUT_PREFIX"
