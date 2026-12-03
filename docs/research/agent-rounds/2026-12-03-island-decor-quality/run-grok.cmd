@echo off
chcp 65001 >nul
cd /d D:\tmp\round-decor
grok --prompt-file D:\tmp\round-decor\P_grok.md --output-format plain -m grok-4.7 --effort high --max-turns 80 --allow Read --allow Grep --allow Glob --allow WebFetch --allow WebSearch --deny Write --deny Edit --deny Bash > D:\tmp\round-decor\r1-grok.raw 2>&1
echo EXIT=%ERRORLEVEL%>> D:\tmp\round-decor\r1-grok.raw
