#!/bin/sh
# Encode the source plates at their native resolution for distribution.
set -eu
mkdir -p public/art
for art in art-source/*.png; do
  name=$(basename "$art" .png)
  magick "$art" -quality 93 -define webp:method=6 "public/art/$name.webp"
done
