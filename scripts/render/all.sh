#!/bin/zsh
# Renderiza todo lo de la portada (solo noche): foto de la calle, fotos de cada modelo,
# vuelo a cada casa y recorrido de la calle. Luego: pnpm render:encode
set -e
cd "$(dirname "$0")/../.."
B=(blender -b --factory-startup --python scripts/render/street.py --)
t=night
"${B[@]}" --time $t --samples 160 --width 2560
"${B[@]}" --time $t --anim beauty --samples 128 --width 2560
for m in olivo ceiba maquilishuat; do
  "${B[@]}" --time $t --anim house --model $m --frames $([ $m = maquilishuat ] && echo 96 || echo 72) --samples 64 --width 1600
done
"${B[@]}" --time $t --anim intro --frames 96 --samples 64 --width 1600
"${B[@]}" --time $t --anim hero --frames 192 --samples 64 --width 1600
pnpm render:encode
echo ALL_DONE
