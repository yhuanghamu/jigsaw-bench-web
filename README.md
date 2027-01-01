# Jigsaw Bench

A tactile jigsaw puzzle that runs locally in your browser.

**[▶ Play Jigsaw Bench](https://yhuanghamu.github.io/jigsaw-bench-web/)** · [Leaderboard](https://yhuanghamu.github.io/jigsaw-bench-web/leaderboard/) · [Submit Result](https://yhuanghamu.github.io/jigsaw-bench-web/submit/)

<p align="center">
  <img src="media/starry-night.gif" alt="The Starry Night jigsaw puzzle timelapse" width="760" />
</p>

## Leaderboard

Submit a PR adding a folder under `submissions/`:

```text
submissions/2027-01-05_model-a/
  metadata.json        # model, harness, thinking_effort, rules_followed
  v1-starry-night/
    config.json        # from exported .zip
    actions.jsonl      # from exported .zip
```

Scores are extracted automatically from `config.json` and `actions.jsonl` when your PR is merged.
