param([string]$Subject)
$ErrorActionPreference = 'Stop'
$deployment = 'greedy-scorpion-117'
$issuer = 'https://supreme-civet-424.clerk.accounts.dev'
$subject = if ($Subject) { $Subject } else { Read-Host 'Clerk Development User ID (user_...)' }
if ($subject -notmatch '^user_[A-Za-z0-9]{1,250}$') { throw 'Expected a Clerk Development user_ ID; no query was run.' }

$owner = "$issuer|$subject"
$args = ConvertTo-Json -InputObject @{ owner = $owner } -Compress
$cli = Join-Path $PSScriptRoot '..\node_modules\convex\bin\main.js'
$lines = & node $cli run syncDiagnostics:ownerSummary $args --deployment $deployment --codegen disable --typecheck disable 2>&1
if ($LASTEXITCODE -ne 0) { throw 'The Development aggregate query failed; output was suppressed.' }
try { $summary = ($lines -join "`n").Trim() | ConvertFrom-Json -Depth 50 }
catch { throw 'The Development aggregate query returned an unreadable result; output was suppressed.' }

Write-Output "Development owner summary: type=$($summary.identityType), eligibility=$($summary.eligibilityPresent), profile=$($summary.profileExists), canonical profile consistent=$($summary.canonicalProfileConsistent), reset generation=$($summary.resetGenerationPresent)."
Write-Output "Records: live=$($summary.liveRows), tombstones=$($summary.tombstones), duplicate keys=$($summary.duplicateKeys), operation receipts=$($summary.operationReceipts), latest update=$($summary.latestUpdate)."
Write-Output "Sync state: initialized=$($summary.state.initialized), sequence=$($summary.state.sequence), live records=$($summary.state.liveRecords), operation count=$($summary.state.operationCount)."
if ($summary.kindCounts.PSObject.Properties.Count -eq 0) { Write-Output 'Synchronized kinds: none' }
else {
  Write-Output 'Live synchronized rows by kind:'
  $summary.kindCounts.PSObject.Properties | Sort-Object Name | ForEach-Object { Write-Output "  $($_.Name): $($_.Value)" }
}
