#!/usr/bin/env bash
# Breaks the mock-up once for each check. Each check must fail on its own fault, and say what is wrong.
# Usage: tests/prove.sh
cd "$(dirname "$0")/.." || exit 2
out=$(mktemp -d); bad=0
run() { # check, checks to run, pages for the long walk
  PAGES=$3 TABS=5 MAX=2 node tests/check.mjs "$2" --break "$1" >"$out/$1" 2>&1
}
run list list "general" & run words list "general" & run press press "voice" & run search search & run keys keys & wait
run layout layout & run jump layout & run axe axe & run question keys & run console search & wait
for c in list words press search keys question layout jump axe console; do
  in=$c; [ $c = question ] && in=keys; [ $c = jump ] && in=layout
  if grep -q "^FAIL $in" "$out/$c"; then echo "ok    $c fails on its fault: $(grep -A1 "^FAIL $in" "$out/$c" | tail -1 | cut -c6-150)"; else bad=1; echo "WRONG $c did not see its fault"; tail -3 "$out/$c"; fi
done
rm -r "$out"; exit $bad
