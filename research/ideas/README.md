# Study ideas together

Start with a sentence, a drawing, or a counterexample and the question you want answered. Keep the original wording, a dated interpretation, any unresolved choices and accepted and rejected examples in a directory per idea. Use synthetic bars and case IDs in Git. Keep private journals and images separate. Freeze the rule, horizon and baseline before measuring outcomes. Save results with the data cutoff, commit, sample and exclusions. Record subsequent changes as new trials.

[First idea and mock examples](R001-london-asia/README.md). [Search outputs and Monte Carlo](../../docs/simulator/search-evidence.md).

## Save a replay figure

With the playground running and its Playwright dependencies installed, copy a local Chart replay link at a closed candle. Run the following from the playground checkout with your own link and a new figure directory.

    node cockpit/tools/replay-figure.js "REPLAY_URL" "research/ideas/IDEA_ID/RUN_ID/trigger"

The tool opens a fresh browser with the playground defaults and locks replay at the requested close. It saves the visible chart and a Markdown caption together. Save the expiry in another directory. Record custom layers, drawings and case marks separately when they belong to an existing browser session. The export uses only the layers visible in its own browser. Use only eligible Study case links for research. The exporter does not assign Study membership.

[See the export check on fixture candles](export-check-fixture/figure.md).
