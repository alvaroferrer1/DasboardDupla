# Si el operador corta las IP de Cloudflare de *.workers.dev (188.114.96/97), este PC entra a DUPLA por otra entrada de Cloudflare.
# Añade (o quita con -Quitar) una línea en el archivo hosts. Pide permiso de administrador. Hace copia hosts.dupla.bak la primera vez.
param([switch]$Quitar)
$Host_ = 'dos-espacios-compartido.dos-espacios-ferris.workers.dev'
$Entradas = '104.18.13.15', '104.18.21.135', '162.159.138.232'
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"")
  if ($Quitar) { $a += '-Quitar' }
  Start-Process powershell -Verb RunAs -ArgumentList $a -Wait; return
}
$hosts = "$env:SystemRoot\System32\drivers\etc\hosts"
if (-not (Test-Path "$hosts.dupla.bak")) { Copy-Item $hosts "$hosts.dupla.bak" }
$lineas = @(Get-Content $hosts | Where-Object { $_ -notmatch [regex]::Escape($Host_) })
if (-not $Quitar) {
  $ip = $Entradas | Where-Object { (Test-NetConnection $_ -Port 443 -WarningAction SilentlyContinue).TcpTestSucceeded } | Select-Object -First 1
  if (-not $ip) { Write-Host 'Ninguna entrada alternativa responde.'; Start-Sleep 5; return }
  $lineas += "$ip $Host_  # DUPLA: ruta alternativa (operador corta 188.114.96/97)"
}
Set-Content -Path $hosts -Value $lineas -Encoding ASCII
ipconfig /flushdns | Out-Null
Write-Host ($(if ($Quitar) { 'Ruta alternativa de DUPLA quitada.' } else { "DUPLA entra ahora por $ip." }))
Start-Sleep 3
