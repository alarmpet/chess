@echo off
chcp 65001 >nul
cd /d D:\tmp\round-decor
agy --add-dir D:\tmp\round-decor --add-dir D:\chess --model gemini-4-hydrogen-high --effort high --print-timeout 45m -p="Read the file D:\tmp\round-decor\P_agy_chess.md with your file-read tool and follow its instructions exactly. Do not use shell tools. Answer in Korean." > D:\tmp\round-decor\r1-agy-hydrogen.raw 2>&1
echo EXIT=%ERRORLEVEL%>> D:\tmp\round-decor\r1-agy-hydrogen.raw
