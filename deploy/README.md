# Deploy

One small folder per host. Nothing in `web/` or `api/` knows where it is deployed; everything a host
needs is environment variables (see `docs/configuration.md`) and the rules in `docs/hosting.md`.

- `compose/`: the API container with Postgres and MinIO, to rehearse hosted mode on your own machine.

Add a folder here when a host is chosen (for example `fly/` with a `fly.toml`, or `vercel/` with the
rewrite of `/api` to the container).
