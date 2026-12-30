#!/bin/zsh
# Makes Demo/preview from the website of the demo: its templates, as the app runs them. Run `rush build` first.
# Use: scripts/demo-preview.sh [<folder of a built Mica repository>]
set -e
here=${0:A:h:h}; mica=${${1:-$here/../..}:A}
work=$mica/examples/.demo; rm -rf $work; mkdir $work; trap 'rm -rf $work' EXIT
rsync -a --exclude preview --exclude node_modules --exclude .astro $here/Demo/ $work/
# The packages of the example website are all that this one needs.
mkdir $work/node_modules; for one in $mica/examples/company-site/node_modules/{@micacms,astro,sharp}; do ln -s ${one:A} $work/node_modules/${one:t}; done
# Without `_`, the path of node, which Astro would write into the templates.
cd $work; env -u _ ASTRO_TELEMETRY_DISABLED=1 node node_modules/astro/bin/astro.mjs build
diff $work/content/.mica/schema.json $here/Demo/content/.mica/schema.json
# Astro writes where each template was: that is the matter of this computer.
grep -rlF $mica $work/preview | xargs sed -i '' "s#$mica##g"
rsync -a --delete $work/preview/ $here/Demo/preview/
du -sh $here/Demo/preview
