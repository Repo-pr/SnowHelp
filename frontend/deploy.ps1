# Build the PWA and publish it to AWS Amplify Hosting (app "SnowHelp", branch "main", Sydney).
# Run from the frontend folder:   .\deploy.ps1
# Needs: `aws login` done, and .env.production.local containing VITE_API_URL.
$ErrorActionPreference = 'Stop'
$AppId = 'd1mgdn23xn0huf'
$Branch = 'main'
$Zip = Join-Path $PSScriptRoot '..\snowhelp-frontend.zip'

Set-Location $PSScriptRoot
if (-not (Test-Path '.env.production.local')) { throw 'Missing .env.production.local with VITE_API_URL (see .env.example)' }

# Build tools print warnings on stderr; judge the build by its exit code, not its output
$ErrorActionPreference = 'Continue'
npm run build 2>&1 | ForEach-Object { "$_" }
$built = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($built -ne 0) { throw 'Build failed' }

# tar writes forward-slash paths. Compress-Archive in Windows PowerShell 5.1 writes
# backslashes, which Amplify (Linux) cannot serve, so don't use it.
if (Test-Path $Zip) { Remove-Item $Zip }
tar.exe -a -cf $Zip -C dist *

$dep = aws amplify create-deployment --app-id $AppId --branch-name $Branch --output json | ConvertFrom-Json
curl.exe -s -f -X PUT -H 'Content-Type: application/zip' --data-binary "@$Zip" $dep.zipUploadUrl
if ($LASTEXITCODE -ne 0) { throw 'Upload failed' }
aws amplify start-deployment --app-id $AppId --branch-name $Branch --job-id $dep.jobId | Out-Null

do {
  Start-Sleep 5
  $status = aws amplify get-job --app-id $AppId --branch-name $Branch --job-id $dep.jobId --query 'job.summary.status' --output text
  Write-Host "Amplify: $status"
} while ($status -in 'PENDING', 'PROVISIONING', 'RUNNING')

if ($status -ne 'SUCCEED') { throw "Deployment $status" }
Write-Host "Live: https://$Branch.$AppId.amplifyapp.com"
