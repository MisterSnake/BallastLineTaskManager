#!/usr/bin/env bash
# Runs the unit and integration tests and merges their coverage into one report in artifacts/coverage.
# Requires a running Docker engine (integration tests use Testcontainers).
set -euo pipefail

cd "$(dirname "$0")"

# Remove earlier results so that stale coverage is never merged into the new report.
rm -rf artifacts/test-results artifacts/coverage

dotnet tool restore

dotnet test --solution BallastLine.slnx \
  --results-directory artifacts/test-results \
  --results-directory-layout per-module \
  --coverlet \
  --coverlet-output-format cobertura \
  --coverlet-include "[BallastLine.*]*" \
  --coverlet-exclude "[*Tests]*" \
  --coverlet-exclude "[BallastLine.Api]Program" \
  --coverlet-exclude-by-file "**/Migrations/*.cs"

dotnet reportgenerator \
  "-reports:artifacts/test-results/**/*cobertura*.xml" \
  "-targetdir:artifacts/coverage" \
  "-reporttypes:Html;Cobertura;TextSummary"

cat artifacts/coverage/Summary.txt
echo "HTML report: artifacts/coverage/index.html"
