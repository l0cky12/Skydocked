#!/bin/bash
# Saves pictures of the states that are hard to reach by hand. Usage: tests/states.sh OUT [width]
cd "$(dirname "$0")/.." || exit 1; o=$1; w=${2:-1440}
s() { node tests/shots.mjs "$o/$1" "${4:-light}" "$2" "$w" "$3"; }
s worst "" '{"people":"worst"}' & s load providers,boxes,vault,memory,usage '{"data":"loading"}' & s err providers,boxes,vault,memory,usage '{"data":"error"}' &
wait
s bad providers,boxes,vault,permissions,voice,account,memory,usage '{"provider":"failing","boxes":"broken","vault":"locked","mic":"blocked","rules":"none","cloud":"hold","sync":"conflict","memory":"none","usage":"none"}' dark &
s none providers,boxes,vault,voice,account '{"provider":"none","boxes":"none","vault":"empty","mic":"none","cloud":"out","sync":"expired"}' &
s home "" '{"where":"home"}' & s web "" '{"where":"web","vault":"open","cloud":"plans"}' &
wait
