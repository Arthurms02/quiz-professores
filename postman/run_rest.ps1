param(
    [string]$BaseUrl = "http://127.0.0.1:8000",
    [string]$AdminUsername = "admin",
    [string]$AdminPassword = "1234",
    [ValidateSet("all", "prepare", "crud", "validation")]
    [string]$Flow = "all"
)

$ErrorActionPreference = "Stop"
$environmentPath = Join-Path $PSScriptRoot "quiz-local.postman_environment.json"
$collections = @{
    prepare = "quiz-preparar.postman_collection.json"
    crud = "quiz-crud.postman_collection.json"
    validation = "quiz-validacoes.postman_collection.json"
}
$selected = if ($Flow -eq "all") { @("prepare", "crud", "validation") } else { @($Flow) }

foreach ($flowName in $selected) {
    $collectionPath = Join-Path $PSScriptRoot $collections[$flowName]
    Write-Host "Executando: $flowName"
    & npx.cmd --yes newman run $collectionPath `
        --environment $environmentPath `
        --env-var "baseUrl=$BaseUrl" `
        --env-var "adminUsername=$AdminUsername" `
        --env-var "adminPassword=$AdminPassword" `
        --bail
    if ($LASTEXITCODE -ne 0) {
        throw "O fluxo '$flowName' falhou (codigo $LASTEXITCODE)."
    }
}
