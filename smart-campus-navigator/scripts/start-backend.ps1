param([ValidateSet('demo', 'mysql')][string]$Profile = 'demo')
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
Push-Location (Join-Path $projectRoot 'backend')
try {
    if ($Profile -eq 'demo') {
        & .\mvnw.cmd spring-boot:run '-Dspring-boot.run.profiles=demo'
    } else {
        & .\mvnw.cmd spring-boot:run
    }
    if ($LASTEXITCODE -ne 0) { throw "Backend exited with code $LASTEXITCODE" }
} finally { Pop-Location }
