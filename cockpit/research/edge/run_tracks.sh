#!/usr/bin/env bash
# Every track of the edge program (D142, stage 3), one after the other (one heavy pass at a time), then the judge.
#   bash cockpit/research/edge/run_tracks.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."
for t in A_killzones B_ict C_smc D_indicators E_time F_multitf G_crosscoin; do
  echo "== $t $(date +%H:%M)"
  node --expose-gc --max-old-space-size=2500 "cockpit/research/edge/02_agents/$t/track.js" 2>&1 | grep -v -i "experimentalwarning\|trace-warnings"
done
echo "== judge $(date +%H:%M)"
node "cockpit/research/edge/03_judge/judge.js" 2>&1 | grep -v -i "experimentalwarning\|trace-warnings"
