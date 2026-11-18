# Tomteplan

A planner for a cabin plot: site, floor and roof plans drawn to scale, a 3D model built from the
measurements, print-ready sheets, and photorealistic renders made by an image AI service from the 3D model.

Two apps in one repository:

| Folder | What | Stack |
| --- | --- | --- |
| `web/` | The planner. All drawing, 3D and PDF work happens in the browser. | Vite, React, TypeScript |
| `api/` | Stores projects and images, and makes the calls to image AI services. | ASP.NET Core (.NET 10), EF Core |

## Run it on your machine

You need Node 20+ and the .NET 10 SDK.

```
# terminal 1: the API on http://localhost:5080
cd api/Tomteplan.Api
dotnet run

# terminal 2: the planner on http://localhost:5173
cd web
npm install
npm run dev
```

Open http://localhost:5173. The dev server forwards `/api` to the API, so there is nothing to configure.
The API keeps its data in `api/Tomteplan.Api/data/` (a SQLite file and an `images` folder).

The planner also works without the API: projects are kept in the browser and saved to `.json` files.
Saving a project to the server and rendering need the API.

## Tests

```
cd web && npm test          # model tests (Vitest)
cd api && dotnet test       # API tests against a throw-away SQLite file
```

## Rendering and API keys

Rendering uses your own API key for an image service (OpenAI today).

- The key is entered in the planner (the key button, top right) and kept **encrypted in your browser**.
- Each render request carries the key in a header. The API uses it for that one call and **never stores
  or logs it**. A test (`RenderTests.The_key_never_appears_in_any_log_line`) enforces this.
- The key is never written to a project file.

In development the API also offers a **Fake** provider that costs nothing and hands back the 3D image,
so the whole flow can be tried without a key that works.

Image services are adapters behind one interface (`IImageRenderProvider`). Adding one is a single class;
see [docs/providers.md](docs/providers.md).

## There is no sign-in

Everything is saved under one built-in anonymous user. **Anyone who can reach a running copy of the API
can see, change and delete every project in it.** That is fine on your own machine or a private network.
Do not put a copy on the open internet as it is; see [docs/roadmap.md](docs/roadmap.md).

## More

- [docs/configuration.md](docs/configuration.md): every setting, for both apps
- [docs/hosting.md](docs/hosting.md): the rules that keep hosting open, and how to deploy
- [docs/providers.md](docs/providers.md): adding an image service
- [docs/roadmap.md](docs/roadmap.md): what is built, what is not
