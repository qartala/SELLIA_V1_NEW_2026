#!/bin/bash
PASS='8732grgqcnwujJ.2J'
SERVER='root@146.190.151.39'
SRC='/home/re00vs/Escritorio/SELLIA_VERSIONMVPFULL1/sssliaaa-main/'
DST='/app/sellia/'

echo "==> Sincronizando archivos..."
sshpass -p "$PASS" rsync -av --checksum \
  --exclude='node_modules' \
  --exclude='dist' \
  --exclude='.git' \
  --exclude='uploads' \
  -e "ssh -o StrictHostKeyChecking=no" \
  "$SRC" "$SERVER:$DST"

echo "==> Reconstruyendo container..."
sshpass -p "$PASS" ssh -o StrictHostKeyChecking=no "$SERVER" \
  "cd /app/sellia && docker compose up -d --build"

echo "==> Listo!"
