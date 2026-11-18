# The Tomteplan API as one container. It listens on $PORT (default 8080) and is configured only through
# environment variables, so it runs unchanged on any host that runs containers.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Build.props ./
COPY Tomteplan.Core/Tomteplan.Core.csproj Tomteplan.Core/
COPY Tomteplan.Infrastructure/Tomteplan.Infrastructure.csproj Tomteplan.Infrastructure/
COPY Tomteplan.Api/Tomteplan.Api.csproj Tomteplan.Api/
RUN dotnet restore Tomteplan.Api/Tomteplan.Api.csproj
COPY Tomteplan.Core/ Tomteplan.Core/
COPY Tomteplan.Infrastructure/ Tomteplan.Infrastructure/
COPY Tomteplan.Api/ Tomteplan.Api/
RUN dotnet publish Tomteplan.Api/Tomteplan.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app ./
ENV PORT=8080 \
    DATA_DIR=/data \
    ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080
ENTRYPOINT ["dotnet", "Tomteplan.Api.dll"]
