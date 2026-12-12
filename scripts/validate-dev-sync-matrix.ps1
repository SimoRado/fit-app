$ErrorActionPreference = 'Stop'

# This matrix deliberately targets only the disposable Development deployment.
$script:deployment = 'greedy-scorpion-117'
$script:issuer = 'https://supreme-civet-424.clerk.accounts.dev'
$script:subject = 'user_codex_matrix_' + [guid]::NewGuid().ToString('N').Substring(0, 16)
$script:identity = @{ subject = $script:subject; issuer = $script:issuer } | ConvertTo-Json -Compress
$runTag = [guid]::NewGuid().ToString('N').Substring(0, 8)
$day = [DateTime]::UtcNow.ToString('yyyy-MM-dd')
$now = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
$nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$script:operation = 0

function Invoke-ConvexFunction([string]$name, [hashtable]$arguments) {
  $json = ConvertTo-Json -InputObject $arguments -Depth 20 -Compress
  $cli = Join-Path $PSScriptRoot '..\node_modules\convex\bin\main.js'
  $lines = & node $cli run $name $json --identity $script:identity --deployment $script:deployment --codegen disable --typecheck disable 2>&1
  if ($LASTEXITCODE -ne 0) { throw "Development function '$name' failed: $($lines -join ' ')" }
  try { return (($lines -join "`n").Trim() | ConvertFrom-Json -Depth 50) }
  catch { throw "Development function '$name' returned an unreadable result." }
}

function Invoke-ReadOnlyQuery([string]$query) {
  $cli = Join-Path $PSScriptRoot '..\node_modules\convex\bin\main.js'
  $lines = & node $cli run --deployment $script:deployment --codegen disable --typecheck disable --inline-query $query 2>&1
  if ($LASTEXITCODE -ne 0) { throw "Development aggregate query failed: $($lines -join ' ')" }
  try { return (($lines -join "`n").Trim() | ConvertFrom-Json -Depth 50) }
  catch { throw 'Development aggregate query returned an unreadable result.' }
}

function New-OperationId {
  $script:operation++
  return ([long]$script:operation).ToString('x32')
}

function Get-ClientId([string]$kind, [hashtable]$row) {
  switch ($kind) {
    'preferences' { return $row.key }
    'nutrition_preferences' { return $row.owner_id }
    'habit_completions' { return "$($row.habit_id):$($row.day)" }
    'habit_progress' { return "$($row.habit_id):$($row.day)" }
    'mission_completions' { return "$($row.mission_id):$($row.day)" }
    'rest_days' { return "$($row.owner_id):$($row.day)" }
    'favorites' { return "$($row.owner_id):$($row.card_id)" }
    default { return $row.id }
  }
}

function Submit-Record([string]$kind, [hashtable]$row, [int]$expectedRevision = 0, [string]$operationId = '') {
  if (-not $operationId) { $operationId = New-OperationId }
  $args = @{
    kind = $kind
    clientId = Get-ClientId $kind $row
    payload = ConvertTo-Json -InputObject $row -Depth 20 -Compress
    expectedRevision = $expectedRevision
    operationId = $operationId
    expectedSubject = $script:subject
  }
  $result = Invoke-ConvexFunction 'sync:apply' $args
  if ($result.status -ne 'applied') { throw "Development rejected synthetic '$kind' test data with status '$($result.status)' ($($result.code))." }
  return $result
}

if ($script:deployment -ne 'greedy-scorpion-117' -or $script:issuer -ne 'https://supreme-civet-424.clerk.accounts.dev' -or $script:subject -notmatch '^user_codex_matrix_[a-f0-9]{16}$') {
  throw 'Disposable Development identity guard failed.'
}

$consent = Invoke-ConvexFunction 'eligibility:accept' @{
  birthDate = '1990-01-01'; timeZone = 'UTC'; termsVersion = '2026-12-12'; privacyVersion = '2026-12-12'; agreed = $true; healthSyncAuthorized = $true
}
$readiness = Invoke-ConvexFunction 'sync:ensureReady' @{ expectedSubject = $subject }
if (-not $readiness.ready) { throw 'Development sync is not ready or is paused; no matrix records were sent.' }
$reservation = Invoke-ConvexFunction 'sync:reserveProfileIdentity' @{ expectedSubject = $subject }
$profileId = [string]$reservation.profileId
if (-not $profileId) { throw 'Development did not reserve a synthetic profile.' }

$habitId = "matrix-$runTag-habit"
$missionId = "matrix-$runTag-mission"
$routineId = "matrix-$runTag-routine"
$workoutId = "matrix-$runTag-workout"
$exerciseId = "matrix-$runTag-exercise"
$workoutExerciseId = "matrix-$runTag-workout-exercise"
$customFoodId = "matrix-$runTag-food"
$habitDayItems = ConvertTo-Json -InputObject @(@{ h = $habitId; n = 'Matrix walk'; d = 1; t = 'b' }) -Compress -Depth 5

$records = @(
  @{ kind = 'profile'; row = @{ id = $profileId; name = 'Synthetic Matrix'; birth_date = '1990-01-01'; height_cm = 170; start_weight = 70; target_weight = 68; experience = 'Beginner'; fitness_goal = 'Health'; growth_goals = ''; language = 'en'; completed_at = $now } },
  @{ kind = 'exercises'; row = @{ id = $exerciseId; name = 'Synthetic Lift'; metric = 'weight_reps'; custom = 1 } },
  @{ kind = 'habits'; row = @{ id = $habitId; owner_id = $profileId; name = 'Matrix walk'; description = ''; category = 'Fitness'; icon = 'walk'; frequency = 'daily'; days = ''; weekly_target = 3; start_date = $day; archived = 0; reminder_time = $null; created_at = $now; habit_type = 'boolean'; target_value = 1; unit = ''; increment = 1; reminder_enabled = 0; reminder_times = '[]'; sort_order = 0 } },
  @{ kind = 'missions'; row = @{ id = $missionId; owner_id = $profileId; title = 'Matrix mission'; type = 'manual'; target = 1; period = 'daily'; active = 1; created_at = $now } },
  @{ kind = 'routines'; row = @{ id = $routineId; owner_id = $profileId; name = 'Matrix routine'; created_at = $now } },
  @{ kind = 'workouts'; row = @{ id = $workoutId; owner_id = $profileId; name = 'Matrix workout'; day = $day; started_at = $now; duration_min = 10; notes = ''; completed = 1; created_at = $now; session_status = 'completed'; elapsed_seconds = 600; running_since_ms = $null; paused_since_ms = $null; paused_seconds = 0; finished_at_ms = $nowMs } },
  @{ kind = 'weights'; row = @{ id = "matrix-$runTag-weight"; owner_id = $profileId; day = $day; kg = 70; note = ''; created_at = $now } },
  @{ kind = 'measurements'; row = @{ id = "matrix-$runTag-measurement"; owner_id = $profileId; day = $day; type = 'waist'; value = 80; unit = 'cm' } },
  @{ kind = 'rest_days'; row = @{ owner_id = $profileId; day = $day } },
  @{ kind = 'favorites'; row = @{ card_id = "matrix-$runTag-card"; owner_id = $profileId } },
  @{ kind = 'preferences'; row = @{ key = "matrix.$runTag.preference"; value = 'v1' } },
  @{ kind = 'nutrition_preferences'; row = @{ owner_id = $profileId; enabled = 1 } },
  @{ kind = 'nutrition_targets'; row = @{ id = "$profileId`:$day"; owner_id = $profileId; effective_day = $day; kcal = 2000; protein = 100; carbs = 200; fat = 60; created_at = $now } },
  @{ kind = 'custom_foods'; row = @{ id = $customFoodId; owner_id = $profileId; name = 'Matrix oats'; kcal_100 = 380; protein_100 = 13; carbs_100 = 68; fat_100 = 7; created_at = $now } },
  @{ kind = 'food_entries'; row = @{ id = "matrix-$runTag-food-entry"; owner_id = $profileId; food_id = $customFoodId; day = $day; meal = 'breakfast'; name = 'Matrix oats'; grams = 50; kcal = 190; protein = 6.5; carbs = 34; fat = 3.5; kcal_100 = 380; protein_100 = 13; carbs_100 = 68; fat_100 = 7; created_at = $now; catalog_food_id = $null } },
  @{ kind = 'habit_completions'; row = @{ id = "$habitId`:$day"; habit_id = $habitId; day = $day; created_at = $now } },
  @{ kind = 'habit_progress'; row = @{ id = "$habitId`:$day"; habit_id = $habitId; day = $day; amount = 1; target_snapshot = 1; unit_snapshot = ''; updated_at = $now } },
  @{ kind = 'habit_days'; row = @{ id = "$profileId`:$day"; owner_id = $profileId; day = $day; status = 'final'; source = 'tracked'; eligible = 1; completed = 1; percent = 100; items = $habitDayItems; updated_at = $now } },
  @{ kind = 'mission_completions'; row = @{ id = "$missionId`:$day"; mission_id = $missionId; day = $day } },
  @{ kind = 'routine_exercises'; row = @{ id = "matrix-$runTag-routine-exercise"; routine_id = $routineId; exercise_id = $exerciseId; position = 0 } },
  @{ kind = 'workout_exercises'; row = @{ id = $workoutExerciseId; workout_id = $workoutId; exercise_id = $exerciseId; position = 0 } },
  @{ kind = 'workout_sets'; row = @{ id = "matrix-$runTag-set"; workout_exercise_id = $workoutExerciseId; set_number = 1; reps = 8; weight_kg = 20; duration_sec = $null; note = ''; completed = 1 } }
)

$firstRevisions = @{}
foreach ($record in $records) {
  $result = Submit-Record $record.kind $record.row
  $firstRevisions[$record.kind] = [int]$result.revision
}

# More preference keys force a multi-page snapshot while staying within ordinary test limits.
$extraPreferences = @()
for ($index = 0; $index -lt 29; $index++) {
  $row = @{ key = "matrix.$runTag.page.$index"; value = "v$index" }
  $extraPreferences += ,$row
  [void](Submit-Record 'preferences' $row)
}

$owner = "$script:issuer|$script:subject"
$summaryQuery = 'const owner = ' + (ConvertTo-Json -InputObject $owner -Compress) + '; const rows = await ctx.db.query("syncRecords").withIndex("by_owner", q => q.eq("owner", owner)).collect(); const operations = await ctx.db.query("syncOperations").withIndex("by_owner", q => q.eq("owner", owner)).collect(); const state = await ctx.db.query("syncState").withIndex("by_owner", q => q.eq("owner", owner)).unique(); const counts = {}; for (const row of rows) if (!row.deleted) counts[row.kind] = (counts[row.kind] ?? 0) + 1; return { totalRows: rows.length, liveRows: rows.filter(row => !row.deleted).length, tombstones: rows.filter(row => row.deleted).length, operationCount: operations.length, sequence: state?.sequence ?? 0, kindCounts: counts };'
$initialSummary = Invoke-ReadOnlyQuery $summaryQuery
if ($initialSummary.totalRows -ne 51 -or $initialSummary.liveRows -ne 51 -or $initialSummary.tombstones -ne 0 -or $initialSummary.operationCount -ne 51 -or @($initialSummary.kindCounts.PSObject.Properties).Count -ne 22) {
  throw "Initial summary mismatch: total rows=$($initialSummary.totalRows), live rows=$($initialSummary.liveRows), tombstones=$($initialSummary.tombstones), operation receipts=$($initialSummary.operationCount), synchronized kinds=$(@($initialSummary.kindCounts.PSObject.Properties).Count)."
}

$snapshot = Invoke-ConvexFunction 'sync:startSnapshot' @{ expectedSubject = $subject }
$firstPage = Invoke-ConvexFunction 'sync:snapshotPage' @{ expectedSubject = $subject; watermark = $snapshot.watermark; paginationOpts = @{ numItems = 50; cursor = $null } }
if ($firstPage.page.Count -ne 50 -or $firstPage.isDone) { throw 'Expected a non-final first page of 50 snapshot rows.' }
$resumeCursor = [string]$firstPage.continueCursor
# Simulate a client restart between pages: continue only from the saved server cursor.
$secondPage = Invoke-ConvexFunction 'sync:snapshotPage' @{ expectedSubject = $subject; watermark = $snapshot.watermark; paginationOpts = @{ numItems = 50; cursor = $resumeCursor } }
if ($secondPage.page.Count -ne 1 -or -not $secondPage.isDone) { throw 'Snapshot continuation did not return the final row.' }

# Retry exactly the same operation ID and payload; it must return the original receipt.
$retryRow = @{ key = "matrix.$runTag.retry"; value = 'once' }
$retryOperationId = 'ffffffffffffffffffffffffffffffff'
$retryArgs = @{ kind = 'preferences'; clientId = $retryRow.key; payload = ConvertTo-Json -InputObject $retryRow -Compress; expectedRevision = 0; operationId = $retryOperationId; expectedSubject = $subject }
$retryFirst = Invoke-ConvexFunction 'sync:apply' $retryArgs
$retryAgain = Invoke-ConvexFunction 'sync:apply' $retryArgs
if ($retryFirst.status -ne 'applied' -or $retryAgain.status -ne 'applied' -or $retryFirst.revision -ne $retryAgain.revision) { throw 'Idempotent retry did not return the same server revision.' }

# Two logical devices edit the same weight from revision 1. One update wins; the stale one conflicts.
$weightRecord = $records | Where-Object kind -eq 'weights' | Select-Object -First 1
$weightId = [string]$weightRecord.row.id
$winner = @{ kind = 'weights'; row = @{ id = $weightId; owner_id = $profileId; day = $day; kg = 69.5; note = 'device A'; created_at = $now } }
$winnerResult = Submit-Record 'weights' $winner.row 1
$staleArgs = @{ kind = 'weights'; clientId = $weightId; payload = ConvertTo-Json -InputObject @{ id = $weightId; owner_id = $profileId; day = $day; kg = 71; note = 'device B stale edit'; created_at = $now } -Compress; expectedRevision = 1; operationId = New-OperationId; expectedSubject = $subject }
$staleResult = Invoke-ConvexFunction 'sync:apply' $staleArgs
if ($winnerResult.revision -ne 2 -or $staleResult.status -ne 'conflict' -or $staleResult.revision -ne 2) { throw 'Concurrent stale edit did not preserve the accepted server version.' }

# A second logical device makes a distinct accepted edit; the change feed must return it.
$targetRecord = $records | Where-Object kind -eq 'nutrition_targets' | Select-Object -First 1
$targetRow = $targetRecord.row.Clone()
$targetRow.kcal = 2100
$targetResult = Submit-Record 'nutrition_targets' $targetRow 1

# Model an offline local outbox change and reconnect by submitting its stable operation ID later.
$offlinePreference = @{ key = "matrix.$runTag.offline"; value = 'queued-while-offline' }
$offlineOperationId = New-OperationId
$offlineArgs = @{ kind = 'preferences'; clientId = $offlinePreference.key; payload = ConvertTo-Json -InputObject $offlinePreference -Compress; expectedRevision = 0; operationId = $offlineOperationId; expectedSubject = $subject }
$offlineResult = Invoke-ConvexFunction 'sync:apply' $offlineArgs
if ($offlineResult.status -ne 'applied') { throw 'The synthetic offline-queued operation did not apply after reconnect.' }

# Explicit delete produces a retained cloud tombstone and a change-feed event.
$favoriteRecord = $records | Where-Object kind -eq 'favorites' | Select-Object -First 1
$favoriteId = Get-ClientId 'favorites' $favoriteRecord.row
$deleteResult = Invoke-ConvexFunction 'sync:apply' @{ kind = 'favorites'; clientId = $favoriteId; payload = $null; expectedRevision = 1; operationId = New-OperationId; expectedSubject = $subject }
if ($deleteResult.status -ne 'applied' -or $deleteResult.revision -ne 2) { throw 'Explicit deletion did not create a tombstone.' }

$finalSummary = Invoke-ReadOnlyQuery $summaryQuery
$changes = Invoke-ConvexFunction 'sync:changes' @{ expectedSubject = $subject; afterSequence = [int]$snapshot.watermark; watermark = [int]$finalSummary.sequence }
if ($finalSummary.totalRows -ne 53 -or $finalSummary.liveRows -ne 52 -or $finalSummary.tombstones -ne 1 -or $finalSummary.operationCount -ne 56 -or $changes.invalidCursor -or -not $changes.done) {
  throw 'Final synthetic live data did not converge to the expected rows, receipts, and change cursor.'
}
if (-not ($changes.events | Where-Object { $_.kind -eq 'favorites' -and $_.deleted })) { throw 'Change feed omitted the explicit deletion tombstone.' }
if (-not ($changes.events | Where-Object { $_.kind -eq 'nutrition_targets' -and -not $_.deleted })) { throw 'Change feed omitted the second-device accepted update.' }

Write-Output 'Development-only sync matrix passed.'
Write-Output "Synchronized kinds: $(@($initialSummary.kindCounts.PSObject.Properties).Count)/22"
Write-Output "Snapshot pages after simulated interruption: $($firstPage.page.Count) + $($secondPage.page.Count)"
Write-Output "Final live rows: $($finalSummary.liveRows); tombstones: $($finalSummary.tombstones); operation receipts: $($finalSummary.operationCount)"
Write-Output 'Verified: idempotent retry, stale concurrent-write conflict, accepted remote modification, reconnect upload, explicit deletion event.'
Write-Output 'Synthetic rows remain on Development; no production deployment or affected account was touched.'
