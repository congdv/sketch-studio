# Contributing

Bug reports and feature suggestions are welcome. Include your operating system, browser, Node version, steps to reproduce, expected result and actual result. Use a disposable project. Remove private recordings, tokens, personal paths and project data from screenshots and logs.

By submitting a contribution, you agree to license it under the [MIT License](LICENSE). Please submit only work you have permission to share and identify any third-party materials and their licenses. Contributions may appear in commercial releases.

## Local checks

```sh
npx tsc -b
npm run lint
npm test
npm run build
```

Keep drawing and timing logic in `src/engine/`, UI in `src/components/`, persistence clients in `src/store/` and local APIs in `server/`. Add a regression test under `tests/` before fixing a bug. Keep tests independent of real accounts and voice models.
