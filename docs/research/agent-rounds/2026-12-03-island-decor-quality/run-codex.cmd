@echo off
chcp 65001 >nul
cd /d D:\chess
codex exec -s read-only --skip-git-repo-check -i D:\tmp\round-decor\shots\chess-desk-sheet.jpg -i D:\tmp\round-decor\shots\voca-farm-sheet.jpg - < D:\tmp\round-decor\P_codex.md > D:\tmp\round-decor\r1-codex.raw 2>&1
echo EXIT=%ERRORLEVEL%>> D:\tmp\round-decor\r1-codex.raw
