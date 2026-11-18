# Image providers

Rendering is not tied to one image service. The API calls services through adapters that implement
`IImageRenderProvider` (`api/Tomteplan.Core/Rendering.cs`).

```
Id, Name, KeyHint, KeyUrl, DefaultModel
Models                       each with: max reference images, sizes, quality levels, cost hint
ValidateKeyAsync(key)        a cheap check that the key works
RenderAsync(request, key)    prompt + ordered reference images in, pictures out
```

The request is provider-neutral: the prompt, the reference images in order (3D base image, plan, then
photos), a size and a quality. The browser builds the prompt and the 3D image and knows nothing about
providers; the render tab builds its menus from `GET /api/render/providers`.

## Adding one (for example OpenRouter)

1. Add `api/Tomteplan.Infrastructure/Rendering/OpenRouterProvider.cs` implementing the interface.
   `OpenAiProvider.cs` is the model to follow; `FakeProvider.cs` is the smallest possible one.
2. Register it in `ServiceCollectionExtensions.cs` next to the others, with its own named `HttpClient`
   that has `.RemoveAllLoggers()`.
3. If the front end is hosted, nothing changes there: it only talks to the Tomteplan API.

No endpoint and no front-end code names a provider.

## Rules for an adapter

- The key is the user's. Put it on the outgoing request and nowhere else: no fields, no caches, no logs,
  no exception messages.
- Throw `RenderProviderException` with one of the codes `invalid-key`, `forbidden`, `rate-limited`,
  `bad-request`, `provider-error`, and a message a person can act on.
- Trim the request to the model's limits (for example fewer reference images) instead of failing.
