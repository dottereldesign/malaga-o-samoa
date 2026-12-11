# Working with local diagnostics

When asked what slowed down or broke in the last 24 hours, query this workstation's existing collector from the repository:

```sh
npm run --silent diagnostics -- summary --since 24h
```

Use the release, time window, session count, last receipt time and failure counts from that response. Narrow the investigation with `slow`, `errors`, `health` or `incident <uuid>`. Resolve a captured first-party bundle location with `symbolicate <release> <bundle.js> <line> <column>`. Small samples, missing hours and disabled recording limit conclusions. Keep synthetic benchmarks separate from visitor reports. The command also works when Vite is stopped. See [Local diagnostics](docs/local-diagnostics.md) for filters, retention and troubleshooting.
