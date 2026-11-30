#!/bin/zsh
# Re-render en alta resolución de lo que se ve a pantalla completa (retina): intro y loop a 2560,
# vuelos a cada casa a 1920. Luego: pnpm render:encode
set -e
cd "$(dirname "$0")/../.."
B=(blender -b --factory-startup --python scripts/render/street.py --)
"${B[@]}" --time night --anim intro --frames 96 --samples 48 --width 2560
"${B[@]}" --time night --anim hero --frames 192 --samples 48 --width 2560
for m in olivo ceiba maquilishuat; do
  "${B[@]}" --time night --anim house --model $m --frames $([ $m = maquilishuat ] && echo 96 || echo 72) --samples 48 --width 1920
done
echo HIRES_DONE
