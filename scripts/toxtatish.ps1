# Bog'cha jarayonlarini to'xtatadi (backend, bot, sayt).
$procs = Get-CimInstance Win32_Process | Where-Object {
    $c = $_.CommandLine
    $c -and $_.ProcessId -ne $PID -and (
        $c -match "bog'cha\\(backend|frontend)" -or
        $c -match "manage\.py (runserver|run_bot)" -or
        $c -match "npm run start -- -p 3000" -or
        $c -match "cloudflared\.exe.*tunnel" -or
        $c -match "tunnel\.ps1"
    ) -and $c -notmatch "toxtatish\.ps1"
}
$ports = Get-NetTCPConnection -LocalPort 3000, 8000 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess
$ids = @($procs.ProcessId) + @($ports) | Where-Object { $_ } | Sort-Object -Unique
foreach ($id in $ids) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
Write-Host "To'xtatildi: $($ids.Count) ta jarayon"
