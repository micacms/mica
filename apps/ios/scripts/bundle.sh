#!/bin/zsh
# Makes Sources/MicaContent/Resources/mica.js from Bridge/bridge.ts and Mica's core.
# It also writes the model of Fixture. Run `rush build` first.
set -e
here=${0:A:h:h}; mica=${here:h:h}
types=$(mktemp -d); trap 'rm -rf $types' EXIT
cat > $types/tsconfig.json <<T
{ "compilerOptions": { "strict": true, "noEmit": true, "target": "ES2023", "lib": ["ES2023"], "module": "ESNext", "moduleResolution": "bundler", "skipLibCheck": true, "types": [],
  "paths": { "@micacms/core/internal": ["$mica/packages/core/dist/internal.d.ts"], "@/*": ["$mica/packages/editor-ui/src/*"] } }, "files": ["$here/Bridge/bridge.ts", "$here/Bridge/messages.ts"] }
T
$mica/packages/core/node_modules/.bin/tsc -p $types/tsconfig.json
$mica/packages/astro/node_modules/.bin/esbuild $here/Bridge/bridge.ts --bundle --minify-syntax --format=iife --target=safari17 --charset=utf8 --legal-comments=inline \
  --define:MICA_VERSION="\"$(node -p "require('$mica/packages/core/package.json').version")\"" \
  --alias:@micacms/core/internal=$mica/packages/core/dist/internal.js --alias:@=$mica/packages/editor-ui/src --outfile=$here/Sources/MicaContent/Resources/mica.js
mkdir -p $here/Fixture/content/.mica
echo "import site from '$here/Fixture/model.ts'; import { createManifest } from '@micacms/core';
console.log(JSON.stringify(createManifest(site, '@micacms/astro'), null, 2));" |
  $mica/packages/astro/node_modules/.bin/esbuild --bundle --format=esm --platform=node --alias:@micacms/core=$mica/packages/core/dist/index.js --outfile=$types/model.mjs --log-level=warning
node $types/model.mjs > $here/Fixture/content/.mica/schema.json
