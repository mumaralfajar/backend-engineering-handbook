FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY src/Belajar.DockerApi/Belajar.DockerApi.csproj src/Belajar.DockerApi/
RUN dotnet restore src/Belajar.DockerApi/Belajar.DockerApi.csproj
COPY src/Belajar.DockerApi/ src/Belajar.DockerApi/
RUN dotnet publish src/Belajar.DockerApi/Belajar.DockerApi.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled AS final
WORKDIR /app
COPY --from=build /app/publish .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Belajar.DockerApi.dll"]
