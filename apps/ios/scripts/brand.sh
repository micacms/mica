#!/bin/zsh
# brand.sh: takes the fonts, the icons and the logo from the Mica editor.
set -e
cd ${0:a:h}/..; mica=${PWD:h:h}; editor=$mica/packages/editor-ui; fonts=Shared/Fonts
mkdir -p $fonts .build
node scripts/icons.mjs $mica
swiftc -o .build/brand scripts/brand.swift
for name in InstrumentSans-Variable InstrumentSans-Variable-LatinExt IBMPlexMono-Regular IBMPlexMono-Regular-LatinExt; do
  .build/brand $editor/src/assets/fonts/$name.woff2 $fonts/$name.ttf
done
.build/brand $editor/public/brand/mica-favicon.svg App/Assets.xcassets/AppIcon.appiconset/icon.png
cp $editor/public/fonts/*-LICENSE.txt $fonts/
cp $editor/node_modules/@lucide/vue/LICENSE $fonts/Lucide-LICENSE.txt
