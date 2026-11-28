# BallastLine Task Manager

Monorepo with a .NET 11 backend (Clean Architecture) and an Angular 22 frontend, backed by PostgreSQL.

## Prerequisites

| Tool    | Required version                    | Verified with |
|---------|-------------------------------------|---------------|
| [Git](https://git-scm.com/downloads) | Any recent version | |
| [.NET SDK](https://dotnet.microsoft.com/download/dotnet/11.0) | 11.0.x (pinned in `backend/global.json`) | 11.0.100 |
| [Node.js](https://nodejs.org/en/download) | `^22.22.3 \|\| ^24.15.0 \|\| >=26` | 26.13.1 |
| npm     | Bundled with Node.js                | 11.20.0       |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/), or Docker Engine | Includes Compose v2 or later | Engine 29.9.3, Compose 5.7.1 |

**Docker must be running** (start Docker Desktop first). It hosts the development database and the containers used
by the integration tests.

To check your setup, run these commands. Each one should succeed:

```sh
git --version
dotnet --list-sdks      # the list includes 11.0.x
node --version
docker info             # fails if Docker is not running
docker compose version
```

Ports **5432** (database), **5080** (API) and **4200** (frontend) must be free.

## Quick start

The commands work in PowerShell, bash and zsh. Run them one at a time. The first run takes a few minutes because it
downloads the PostgreSQL image and the packages.

**1. Get the code**

```sh
git clone https://github.com/MisterSnake/BallastLineTaskManager.git
cd BallastLineTaskManager
```

**2. Start the database and create its schema**

```sh
docker compose up -d --wait
cd backend
dotnet tool restore
dotnet restore BallastLine.slnx
dotnet ef database update --project src/BallastLine.Infrastructure --startup-project src/BallastLine.Api
```

The last command ends with `Done.`

**3. Start the API**, still in `backend/`:

```sh
dotnet run --project src/BallastLine.Api
```

Wait for `Now listening on: http://localhost:5080`, and leave this terminal open.

**4. Start the frontend** in a second terminal, from the repository root:

```sh
cd frontend
npm ci
npm start
```

**5. Open <http://localhost:4200>.** The home view shows **Backend: Available** and **Database: Available**.

### Stopping

Press `Ctrl+C` in both terminals, then stop the database from the repository root (its data is kept):

```sh
docker compose down
```

### Running it again

With Docker running, start the database and the API, beginning at the repository root:

```sh
docker compose up -d --wait
cd backend
dotnet run --project src/BallastLine.Api
```

In a second terminal, from the repository root:

```sh
cd frontend
npm start
```

After pulling new changes, repeat steps 2 to 4 so that new packages and migrations are applied.

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `failed to connect to the docker API` | Docker is not running. Start Docker Desktop, wait until it is ready and retry. |
| The home view shows **Backend: Unreachable** | The API is not running. Complete step 3, then reload the page. |
| The home view shows **Database: Unavailable** | Run `docker compose up -d --wait`, then reload the page. The API log shows the cause. |
| `dotnet` reports that a compatible SDK was not found | Install the .NET 11 SDK; `backend/global.json` requires it. |
| `dotnet ef` or `reportgenerator` is not found, or `dotnet test` fails mentioning VSTest | Run the command from `backend/`, which holds the SDK, test and tool settings. For missing tools, also run `dotnet tool restore`. |
| `dotnet ef` reports a missing `project.assets.json` or a failed build | Run `dotnet restore BallastLine.slnx`, then retry. |
| On Windows, a .NET DLL cannot be loaded and the error shows `0x800711C7` (blocked by an Application Control policy) | Windows blocked a locally built, unsigned DLL, for example through Smart App Control. This is not a test or code failure, and it can affect coverage runs, which rewrite DLLs, even when `dotnet test` passes. The `Microsoft-Windows-CodeIntegrity/Operational` event log names the blocked file. On a managed computer, ask your administrator. |
| Port 5080 or 4200 is already in use | Stop the other program, often an earlier run of this app. |
| `npm ci` fails with `EBUSY` | Stop the running frontend (`npm start`), then retry. |
| Port 5432 is already in use, or the database rejects the password | Another PostgreSQL is probably using the port. Stop it, or use another port as described below. |

**Using another database port**, for example 5433:

1. In `docker-compose.yml`, change `127.0.0.1:5432:5432` to `127.0.0.1:5433:5432`.
2. Set the connection string in **each** terminal that runs `dotnet ef` or the API.

   PowerShell:

   ```powershell
   $env:ConnectionStrings__Default = "Host=localhost;Port=5433;Database=ballastline;Username=ballastline;Password=ballastline_local"
   ```

   bash or zsh:

   ```sh
   export ConnectionStrings__Default="Host=localhost;Port=5433;Database=ballastline;Username=ballastline;Password=ballastline_local"
   ```

3. Continue from step 2 of the Quick start. If you are already in `backend/`, run `docker compose up -d --wait` there;
   Docker Compose finds the file in the parent folder.

## Repository layout

```
backend/                           Everything for the .NET backend
  src/
    BallastLine.Domain/            Domain model (no dependencies)
    BallastLine.Application/       Use cases and abstractions
    BallastLine.Infrastructure/    EF Core, Dapper, PostgreSQL
    BallastLine.Api/               HTTP host and composition root
  tests/
    BallastLine.UnitTests/
    BallastLine.IntegrationTests/
  BallastLine.slnx                 Solution: the list of backend projects
  Directory.Build.props            Build settings shared by all projects
  Directory.Packages.props         NuGet package versions shared by all projects
  global.json                      .NET SDK version and test runner
  .config/dotnet-tools.json        Local tools: dotnet-ef and ReportGenerator
  coverage.ps1, coverage.sh        Tests with one combined coverage report
frontend/                          Angular application
openspec/                          Specifications and change proposals
docker-compose.yml                 Development PostgreSQL
```

References only point inward: `Api -> Infrastructure -> Application -> Domain`.

Run **backend** commands from `backend/`, **frontend** commands from `frontend/` and **Docker Compose** commands
from the repository root. `dotnet` looks for `global.json` and the local tools in the current folder and its
parents, so backend commands do not work correctly from the repository root.

## Database

```sh
docker compose up -d --wait   # start PostgreSQL and wait until it is healthy
docker compose ps             # check its status
docker compose down           # stop it (data is kept; add -v to delete it)
```

PostgreSQL listens on `localhost:5432`. The credentials in `docker-compose.yml` and
`appsettings.Development.json` are for local development only. Override the API connection string with the
`ConnectionStrings__Default` environment variable.

## Backend

Run the commands in this section and in the next three from `backend/`.

```sh
dotnet tool restore               # restores dotnet-ef and ReportGenerator
dotnet build BallastLine.slnx     # restores packages and builds; warnings are errors
```

## Database migrations

The schema is created and changed only through EF Core migrations. The API does **not** migrate the database on
startup, so apply migrations explicitly after starting PostgreSQL. First run both [Backend](#backend) commands:
`dotnet ef` builds the projects but does not restore their NuGet packages.

```sh
dotnet ef database update --project src/BallastLine.Infrastructure --startup-project src/BallastLine.Api
```

To add a migration after changing the model (replace `MigrationName`):

```sh
dotnet ef migrations add MigrationName --project src/BallastLine.Infrastructure --startup-project src/BallastLine.Api --output-dir Persistence/Migrations
```

Until the first entity is added, EF Core warns that it found no `IEntityTypeConfiguration` types. This is expected.

## Running the API

Start the database and apply the migrations first, then:

```sh
dotnet run --project src/BallastLine.Api
```

The API listens on <http://localhost:5080> in the Development environment. To check it, open
<http://localhost:5080/health> in a browser, or run (in Windows PowerShell, type `curl.exe` instead of `curl`):

```sh
curl http://localhost:5080/health
```

```json
{"status":"Healthy","entries":{"database":{"status":"Healthy"}}}
```

If the database cannot be reached, `/health` returns **503** with `Unhealthy` statuses and no other details; the
cause is in the API log. Every other 4xx and 5xx response is an RFC 9457 ProblemDetails document
(`application/problem+json`) with a `traceId` that also identifies the request in the logs.

## Backend tests and coverage

Tests run on Microsoft.Testing.Platform (configured in `global.json`). Integration tests start their own
PostgreSQL container with Testcontainers, so Docker must be running; the compose database is not needed.

```sh
dotnet test --solution BallastLine.slnx                       # all tests
dotnet test --project tests/BallastLine.UnitTests     # unit tests only
dotnet test --project tests/BallastLine.IntegrationTests
```

To run all tests and merge unit and integration coverage into **one** report:

```powershell
./coverage.ps1     # PowerShell
```

```sh
./coverage.sh      # bash
```

The HTML report is written to `backend/artifacts/coverage/index.html` and the text summary to
`backend/artifacts/coverage/Summary.txt`. Test projects, EF Core migrations and the `Program.cs` bootstrap are
excluded. If PowerShell blocks the script, run
`powershell -ExecutionPolicy Bypass -File ./coverage.ps1`.

## Frontend

The Angular app lives in `frontend/` (standalone components, zoneless change detection, signals, Vitest). The
Node.js and npm versions in [Prerequisites](#prerequisites) are required; the Angular CLI is installed locally, so
no global install is needed. Run these commands from `frontend/`:

```sh
npm ci                                   # install dependencies
npm start                                # dev server on http://localhost:4200
npm test -- --watch=false                # run the tests once (omit --watch=false to watch)
npm test -- --watch=false --coverage     # run the tests with a coverage report in frontend/coverage/
npm run build                            # production build in frontend/dist/
```

The dev server proxies `/api` and `/health` to the API at <http://localhost:5080> (`proxy.conf.json`), so the
browser stays same-origin and no CORS setup is needed. Start the API first to see it as healthy. Frontend coverage
is reported separately from the backend report.

## Dependency notes

- All NuGet versions are managed in `backend/Directory.Packages.props`.
- MediatR is pinned to **12.5.0**, the last Apache-2.0 release. Later versions use a dual commercial license,
  so do not upgrade it without reviewing the license.
- Coverage uses `coverlet.MTP` rather than `coverlet.collector`: xUnit v3 runs on Microsoft.Testing.Platform,
  which the .NET 11 SDK cannot drive through VSTest data collectors.
