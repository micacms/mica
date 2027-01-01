#!/bin/zsh
# Makes Sources/MicaContent/Resources/mica.js from Bridge/bridge.ts and Mica's core.
# It also writes the models of Fixture and Demo, and copies the licences of all that is in the app. Run `rush build` first.
set -e; setopt extendedglob
here=${0:A:h:h}; mica=${here:h:h}
# esbuild writes the paths of the modules into the bundle, from the folder where it runs.
cd $mica
types=$(mktemp -d); trap 'rm -rf $types' EXIT
cat > $types/tsconfig.json <<T
{ "compilerOptions": { "strict": true, "noUnusedLocals": true, "noEmit": true, "target": "ES2023", "lib": ["ES2023"], "module": "ESNext", "moduleResolution": "bundler", "skipLibCheck": true, "types": [],
  "paths": { "@micacms/core/internal": ["$mica/packages/core/dist/internal.d.ts"], "@/lib/language": ["$here/Bridge/language.ts"], "@/*": ["$mica/packages/editor-ui/src/*"], "@runtime/*": ["$mica/packages/runtime/src/*"] } }, "include": ["$here/Bridge/*.ts"] }
T
$mica/packages/core/node_modules/.bin/tsc -p $types/tsconfig.json
$mica/packages/astro/node_modules/.bin/esbuild $here/Bridge/bridge.ts --bundle --minify-syntax --format=iife --target=safari17 --charset=utf8 --legal-comments=inline \
  --define:MICA_VERSION="\"$(node -p "require('$mica/packages/core/package.json').version")\"" \
  --alias:@micacms/core/internal=$mica/packages/core/dist/internal.js --alias:@/lib/language=$here/Bridge/language.ts --alias:@=$mica/packages/editor-ui/src --alias:@runtime=$mica/packages/runtime/src --outfile=$here/Sources/MicaContent/Resources/mica.js
# model <model.ts> <schema.json> [<language>]: writes the model as the app reads it. The demo has each kind of field.
model() {
  mkdir -p ${2:h}
  echo "import site from '$1'; import { createManifest } from '@micacms/core'; import { FIELD_OPTIONS } from '@micacms/core/internal';
  const text = JSON.stringify(createManifest(site, '@micacms/astro'), null, 2), missing = Object.keys(FIELD_OPTIONS).filter((kind) => !text.includes('\"kind\": \"' + kind + '\"'));
  if ('$3' && missing.length) throw new Error('The demo has no field of the kind ' + missing.join(', '));
  console.log(text);" |
    $mica/packages/astro/node_modules/.bin/esbuild --bundle --format=esm --platform=node --define:LANGUAGE="\"$3\"" --alias:@micacms/core/internal=$mica/packages/core/dist/internal.js --alias:@micacms/core=$mica/packages/core/dist/index.js --outfile=$types/model.mjs --log-level=warning
  node $types/model.mjs > $2
}
model $here/Fixture/model.ts $here/Fixture/content/.mica/schema.json
model $here/Demo/model.ts $here/Demo/content/.mica/schema.json en
model $here/Demo/model.ts $here/Demo/schema.de.json de

# Each icon that a model can name needs its drawing: scripts/icons.mjs takes them from the web editor.
node -e "import('$mica/packages/core/dist/internal.js').then(({ ICONS }) => {
  const missing = ICONS.filter((name) => !require('node:fs').existsSync('$here/App/Assets.xcassets/model-' + name + '.imageset'));
  if (missing.length) throw new Error('No drawing for the icons ' + missing.join(', ') + '. Run node scripts/icons.mjs.');
})"

# The app shows them. They need the packages of Swift, so a computer without Swift keeps the ones in Git.
if ! command -v swift > /dev/null; then echo "No Swift here: the licence texts stay as they are."; exit; fi
licences=$here/App/Licenses; rm -rf $licences; mkdir $licences
$here/scripts/libgit2.sh; swift package --package-path $here resolve
cp $here/Vendor/libgit2/upstream/COPYING $licences/libgit2-LICENSE.txt
# SwiftNIO SSH and the packages that it needs have the same licence. Some have a notice of their own.
packages=$here/.build/checkouts
{ cat $packages/swift-nio-ssh/LICENSE.txt; for one in $packages/*/NOTICE.txt; do echo "\n---- ${one:h:t} ----\n"; cat $one; done } > $licences/SwiftNIO-LICENSE.txt
cp $mica/LICENSE $licences/Mica-LICENSE.txt
cp $mica/packages/core/node_modules/zod/LICENSE $licences/Zod-LICENSE.txt
cp $mica/packages/editor-ui/node_modules/@lucide/vue/LICENSE $licences/Lucide-LICENSE.txt
cp $mica/packages/editor-ui/node_modules/@markdoc/markdoc/LICENSE $licences/Markdoc-LICENSE.txt
# The preview of the demo contains a part of Astro, and of the packages that it needs in each page. piccolore is a fork of picocolors, without a licence text.
cp $mica/packages/astro/node_modules/astro/LICENSE $licences/Astro-LICENSE.txt
for one in @oslojs/encoding clsx cookie devalue html-escaper picocolors; do
  echo "\n---- $one ----\n"; cat $mica/common/temp/node_modules/.pnpm/${one/\//+}@*/node_modules/$one/(#i)license*([1])
done >> $licences/Astro-LICENSE.txt
