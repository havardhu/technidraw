# Roadmap

What exists, and what was left for later on purpose.

## Built

- **Planner in Vite + React.** Everything the single-page planner did: plans, roofs with posts,
  foundations, decks, railings, trees, hot tub, window bars, print at scale, 3D model, document wizard.
- **Projects on the server.** Save a project to the API and it opens on any computer that reaches it.
  Changes save automatically; a version number stops two open tabs overwriting each other; history keeps
  a snapshot per quiet period. Photos and renders are stored with the project.
- **Render providers.** Provider interface in the API, OpenAI adapter, fake adapter, one streaming render
  request. Keys are encrypted in the browser and never stored on the server.
- **Hosting-neutral shape.** Static front end, one container, environment variables, SQLite/Postgres and
  folder/S3 behind interfaces.

## Not yet

- **TypeScript types for the planner code.** The planner was ported as JavaScript modules (`.js`/`.jsx`)
  so it could be verified against the original quickly. New code (API client, key vault, image store,
  render client) is strict TypeScript. Typing `model/plan-model.js` and splitting it by topic is the next
  step; the model tests in `web/src/model/` are the safety net.
- **A local component library.** `web/src/ui/workbench.js` is the vendored bundle of the Workbench design
  system the planner was built with. Replacing it with a small set of hand-kept components is open.
- **Database migrations.** The API creates its tables on first start (`EnsureCreated`). Before the schema
  has to change under real data: `dotnet ef migrations add Initial`, apply migrations at deploy time, and
  set `DATABASE_AUTO_CREATE=false`.
- **Accounts.** One anonymous user owns everything. `ICurrentUser` is the single place that answers "who
  is calling"; real accounts mean a second implementation that reads an OpenID Connect token, a sign-in
  button, and assigning the anonymous user's projects to the first real account.
- **Render limits.** None. Add a limit per network address before hosting publicly.
- **OpenRouter adapter**, sharing a project between people, server-made PDF.

## Out of scope

- Kartverket terrain data.
