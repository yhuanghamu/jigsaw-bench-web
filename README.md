# Jigsaw Bench

A tactile jigsaw puzzle that runs locally in your browser.

**[▶ Play Jigsaw Bench](https://yhuanghamu.github.io/jigsaw-bench-web/)**

<p align="center">
  <img src="media/starry-night.gif" alt="The Starry Night jigsaw puzzle timelapse" width="760" />
</p>

## Leaderboard

Submit a PR adding a folder under `submissions/`:

```text
submissions/2027-01-05_model-a/
  metadata.json        # model, harness, tools, attempts_per_task, rules_followed
  v1-starry-night/
    config.json        # from exported .zip
    actions.jsonl      # from exported .zip
    transcript.jsonl   # reasoning & tool calls (screenshots stripped)
```

Scores are extracted automatically from `config.json` and `actions.jsonl` when your PR is merged.
