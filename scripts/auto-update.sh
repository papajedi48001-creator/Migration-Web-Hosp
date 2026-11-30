#!/usr/bin/env bash
# ดึงโค้ดใหม่จาก GitHub (branch main) มาใช้เอง ไม่ต้องเข้าเครื่องไป git pull
# build-site.sh เรียกทุก 5 นาที (cron ทุกนาที) ถ้ามีโค้ดใหม่ build-site.sh จะเริ่มใหม่ด้วยโค้ดใหม่และ build หน้าเว็บให้
#
#   exit 0 = ดึงโค้ดใหม่แล้ว   exit 1 = ไม่มีอะไรใหม่ หรือดึงไม่ได้ (เขียนเหตุผลลง log)
#
# ปลอดภัยไว้ก่อน: ดึงเฉพาะแบบ fast-forward และเฉพาะเมื่อไม่มีใครแก้ไฟล์บนเครื่องเอง
# ปิดได้ด้วย AUTO_UPDATE=0 ใน .env
# สิ่งที่ยังต้องทำเอง (เขียนเตือนไว้ใน /var/log/hospweb-build.log):
#   แก้ directus/  -> sudo ./scripts/setup-server.sh cms   (ต้องใช้รหัส 2FA ของ admin)
#   แก้ nginx/ หรือ compose.yaml -> sudo ./scripts/setup-server.sh
set -euo pipefail
cd "$(dirname "$0")/.."
log() { echo "[$(date '+%F %T')] $*"; }

[[ $(git symbolic-ref --short HEAD 2> /dev/null) == main ]] || exit 1
timeout 60 git fetch -q origin main 2> /dev/null || { log "auto-update: ต่อ GitHub ไม่ได้ ข้ามรอบนี้"; exit 1; }
old=$(git rev-parse HEAD)
new=$(git rev-parse FETCH_HEAD)
[[ $old != "$new" ]] || exit 1
if ! git merge-base --is-ancestor "$old" "$new"; then
	log "auto-update: โค้ดบนเครื่องมี commit ที่ไม่อยู่บน GitHub ไม่ดึงอัตโนมัติ (ตรวจด้วย git log)"
	exit 1
fi
if [[ -n $(git status --porcelain --untracked-files=no) ]]; then
	log "auto-update: มีไฟล์ถูกแก้บนเครื่อง ไม่ดึงอัตโนมัติ (ตรวจด้วย git status)"
	exit 1
fi
git merge -q --ff-only "$new"
log "auto-update: อัปเดตโค้ด ${old:0:7} -> ${new:0:7}"

changed=$(git diff --name-only "$old" "$new")
if grep -qE '^site/package(-lock)?\.json$' <<< "$changed"; then
	./scripts/build-site.sh --install || log "auto-update: ติดตั้ง package ไม่สำเร็จ รันเอง: sudo ./scripts/build-site.sh --install"
fi
grep -q '^directus/' <<< "$changed" && log "auto-update: !! มีช่องหรือตารางใหม่ในหลังบ้าน ต้องรันเอง: cd /opt/hospweb && sudo ./scripts/setup-server.sh cms"
grep -qE '^(nginx/|compose\.yaml$)' <<< "$changed" && log "auto-update: !! มีการแก้ nginx หรือ compose ต้องรันเอง: cd /opt/hospweb && sudo ./scripts/setup-server.sh"
exit 0
