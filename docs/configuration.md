# Configuration

Everything is set through environment variables. Nothing in the code assumes a particular host.

## API (`api/`)

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | (ASP.NET default; 5080 with `dotnet run`) | Port to listen on. Hosts set this for containers. |
| `DATA_DIR` | `data/` next to the app | Where the SQLite file and the image folder live when no other storage is set. |
| `DATABASE_PROVIDER` | `sqlite` | `sqlite` or `postgres`. |
| `DATABASE_URL` | SQLite file in `DATA_DIR` | A connection string, or a `postgres://user:password@host:port/db` address. Required for Postgres. |
| `DATABASE_AUTO_CREATE` | `true` | Create the tables on start if they are missing. |
| `BLOB_PROVIDER` | `file` | `file` (a folder) or `s3` (any S3-compatible bucket). |
| `BLOB_PATH` | `DATA_DIR/images` | Folder for images when `BLOB_PROVIDER=file`. |
| `BLOB_S3_BUCKET` | | Bucket name. Required for `s3`. |
| `BLOB_S3_ENDPOINT` | | Service address for R2, Tigris, Backblaze, MinIO. Leave empty for AWS S3. |
| `BLOB_S3_REGION` | | Region (AWS), or `auto`. |
| `BLOB_S3_ACCESS_KEY`, `BLOB_S3_SECRET_KEY` | | Credentials for the bucket. |
| `CORS_ORIGINS` | | The front end's address(es), comma-separated. Only needed when the front end and the API are on different addresses. |
| `RENDER_ENABLE_FAKE` | off (on with `dotnet run`) | `true` adds the no-cost Fake image provider. |
| `RENDER_OPENAI_BASE_URL` | `https://api.openai.com` | Where the OpenAI adapter sends requests. |

There is no setting for an image-service API key, on purpose: keys belong to users and arrive with each
render request.

## Front end (`web/`)

Set at build time (see `web/.env.example`).

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_API_URL` | empty = same origin | Address of the API. Empty covers the dev proxy and single-address hosting. |
| `VITE_RENDER_URL` | `VITE_API_URL` | Send render requests (up to two minutes long) straight to this address instead. |
| `VITE_DEV_API` | `http://localhost:5080` | Development only: where the dev server forwards `/api`. |

The build writes a content security policy into `index.html` that lets the page talk only to its own
origin and the two addresses above.
