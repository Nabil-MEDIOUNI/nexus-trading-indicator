#!/usr/bin/env bash
# D160: the base rebuilt under the trading rule (no time exit), beside the first one, three coins at a time:
# session-edge2/v3 (the label rows), then autopsy-v3 (base L from them, base C on its own). The first base stays as it was.
#   bash cockpit/research/autopsy/05_improve/rebuild.sh
set -u
cd "$(dirname "$0")/../../../.."
R="$LOCALAPPDATA/nexus-cockpit/research"
V3="$R/session-edge2/v3"
A3="$R/autopsy-v3"
mkdir -p "$V3" "$A3"
COINS="ADA ALGO ATOM BNB BTC CRV DOGE DOT ETH JTO JUP LINK LTC SOL XRP"
# D164: the refresh ends the window today (LABEL_TO, AUTOPSY_END as ISO days); unset, the first run's 2026-10-17
export LABEL_TO="${LABEL_TO:-}" AUTOPSY_END="${AUTOPSY_END:-}"
[ -z "$LABEL_TO" ] && unset LABEL_TO
[ -z "$AUTOPSY_END" ] && unset AUTOPSY_END
echo "labels: $(date)"
printf '%s\n' $COINS | xargs -P 3 -I{} node --no-warnings cockpit/research/session-edge2/label.js {} "$V3"
echo "base L: $(date)"
ROWS2_DIR="$V3" AUTOPSY_OUT="$A3" node --no-warnings --max-old-space-size=6000 cockpit/research/autopsy/02_base/base_l.js
echo "base C: $(date)"
AUTOPSY_OUT="$A3" node --no-warnings --max-old-space-size=6000 cockpit/research/autopsy/02_base/base_c.js
echo "done: $(date)"
