# Publishing the app

After committing app changes on main, use `npm run publish:pages` to push main and the prebuilt Pages branch together. Do not wait for deployment or test the live site unless asked.

# Working with local diagnostics

When asked what slowed down or broke in the last 24 hours, query this workstation's existing collector from the repository:

```sh
npm run --silent diagnostics -- summary --since 24h
```

Use the release, time window, session count, last receipt time and failure counts from that response. Narrow the investigation with `slow`, `errors`, `health` or `incident <uuid>`. Resolve a captured first-party bundle location with `symbolicate <release> <bundle.js> <line> <column>`. Small samples, missing hours and disabled recording limit conclusions. Keep synthetic benchmarks separate from visitor reports. The command also works when Vite is stopped. See [Local diagnostics](docs/local-diagnostics.md) for filters, retention and troubleshooting.

For release comparisons, `npm run --silent diagnostics -- lab` reads saved Lighthouse runs independently of the 24-hour local session collector. Release-upgrade and mobile-journey JSON in the neighbouring lab directory are synthetic reports. Use the embedded build, engine, duration and completion status when citing them.
