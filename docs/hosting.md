# Hosting

The app runs on localhost first. These rules keep every hosting choice open; nothing here has been
decided for a particular provider.

1. **The front end is static files.** `npm run build` writes `web/dist/`. Any static host can serve it, or
   the API container can (copy `web/dist/` to `wwwroot/` next to the API).
2. **The API is one Docker image** (`api/Dockerfile`) that listens on `PORT`.
3. **All configuration is environment variables** ([configuration.md](configuration.md)).
4. **The API keeps no state of its own** when hosted: Postgres for data, an S3-compatible bucket for images.
   It can be restarted, moved or run as several copies.
5. **Standard building blocks only:** Postgres and S3-compatible storage now, OpenID Connect when accounts
   are added.
6. **Two ways to connect the halves:**
   - *Same address:* the static host forwards `/api` to the container, or the container serves the front end.
     Leave `VITE_API_URL` empty.
   - *Separate addresses:* build the front end with `VITE_API_URL=https://api.example.com` and set
     `CORS_ORIGINS=https://app.example.com` on the API.
7. **Deploy scripts live in `deploy/`**, one folder per host. Changing host means adding a folder.
8. **Health check:** `GET /api/health`. Logs go to standard output.
9. **The content security policy is part of the front-end build**, not a host setting.
10. **Render requests can run for two minutes.** Some static hosts cut forwarded requests short. If renders
    fail after a fixed time, build the front end with `VITE_RENDER_URL` set to the API's own address (and
    list the front end in `CORS_ORIGINS`). The container host must allow long requests.

## Before anything goes on the open internet

- There is no sign-in. Add accounts first, or put the host's own access protection in front.
- Add a limit on renders per network address, so the API cannot be used as a free relay.
- Serve over HTTPS only: every render request carries the user's API key in a header.
- Check that the host's own access logs do not record request headers.
- Switch from "create tables on start" to EF Core migrations (see [roadmap.md](roadmap.md)).

## Rehearsing hosted mode locally

`deploy/compose/docker-compose.yml` runs the API container against Postgres and MinIO, the same way a
hosted copy would:

```
cd deploy/compose
docker compose up --build
# API on http://localhost:8080; run the front end with VITE_DEV_API=http://localhost:8080 npm run dev
```
