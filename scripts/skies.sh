#!/usr/bin/env bash
# Optional offline texture bake. Requires g++ with OpenMP and ImageMagick.
set -eu -o pipefail
cd "$(dirname "$0")/.."
mkdir -p .cache public/textures src/art/skies
g++ -std=c++17 -O3 -ffast-math -fopenmp scripts/sky.cpp -o .cache/sky
for index in ${*:-1 2 3 4}; do
  width=5120
  if [ "$index" = 1 ]; then width=6400; fi
  OMP_NUM_THREADS=3 .cache/sky "$index" "$width" | convert ppm:- -sampling-factor 4:4:4 -quality 92 "public/textures/orbit-$index.jpg"
  convert "public/textures/orbit-$index.jpg" -thumbnail 640x320 -strip -quality 61 "src/art/skies/orbit-$index.webp"
done
