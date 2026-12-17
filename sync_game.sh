#!/bin/sh
# Copy the current build of the game into the repo and push; the workflow does the rest.
set -e
cd "$(dirname "$0")"
rm -rf game && mkdir game
cp /mnt/project-files/luodeng/index.html game/
cp -r /mnt/project-files/luodeng/art game/
git add -A game
git commit -m "${1:-更新游戏}" && git push origin main
