# Cloudflare tunnel: saytni (3000) internetga https orqali chiqaradi va kuzatib turadi.
# Manzil logs\webapp_url.txt ga yoziladi, bot uni o'zi o'qiydi. Tunnel o'lsa - yangisi ochiladi.
$root = Split-Path -Parent $PSScriptRoot
$logs = Join-Path $root "logs"
$log = Join-Path $logs "tunnel.log"
$urlFile = Join-Path $logs "webapp_url.txt"
while ($true) {
    Remove-Item -LiteralPath $log, $urlFile -ErrorAction SilentlyContinue
    $p = Start-Process -FilePath (Join-Path $root "tools\cloudflared.exe") -PassThru -WindowStyle Hidden `
        -ArgumentList "tunnel", "--no-autoupdate", "--url", "http://localhost:3000", "--logfile", "`"$log`""
    $url = $null
    $started = Get-Date
    while (-not $p.HasExited) {
        Start-Sleep -Seconds 3
        if (-not $url) {
            $m = Select-String -LiteralPath $log -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($m) {
                $url = $m.Matches[0].Value + "/ota-ona"
                Set-Content -LiteralPath $urlFile -Value $url -Encoding ascii -NoNewline
            } elseif (((Get-Date) - $started).TotalSeconds -gt 90) { break }
        } elseif (Select-String -LiteralPath $log -Pattern "Tunnel not found" -Quiet -ErrorAction SilentlyContinue) { break }
    }
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 15
}
