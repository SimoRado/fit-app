$ErrorActionPreference = 'Stop'
$flagName = 'EXPO_PUBLIC_CUBYFIT_SQLITE_EXPORT_ONLY'
$priorValue = [Environment]::GetEnvironmentVariable($flagName, 'Process')

try {
  [Environment]::SetEnvironmentVariable($flagName, '1', 'Process')
  Write-Output 'Starting the export-only Expo Go entry. Keep the app closed until Metro shows the QR code.'
  Write-Output 'Stop Metro with Ctrl+C after exporting. The original package entry and process environment will be restored.'
  & npx expo start --go --lan --clear
  if ($LASTEXITCODE -ne 0) { throw 'Expo CLI exited with an error.' }
}
finally {
  [Environment]::SetEnvironmentVariable($flagName, $priorValue, 'Process')
}
