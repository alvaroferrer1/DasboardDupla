# Abre la web real de DUPLA en una ventana nueva de Firefox con tu sesión ya iniciada (perfil solo para DUPLA en
# %USERPROFILE%\.dupla\firefox; no toca tu Firefox normal). Uso: npm run firefox   o   ... -File scripts\abrir-firefox.ps1 '#/finanzas'
param([string]$Ruta = '#/inicio')
$ErrorActionPreference = 'Stop'
$Fx = @("$env:ProgramFiles\Mozilla Firefox\firefox.exe", "${env:ProgramFiles(x86)}\Mozilla Firefox\firefox.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $Fx) { throw 'No encuentro Firefox instalado.' }
$Perfil = Join-Path $env:USERPROFILE '.dupla\firefox'
New-Item -ItemType Directory -Path $Perfil -Force | Out-Null
Get-CimInstance Win32_Process -Filter "Name='firefox.exe'" | Where-Object { $_.CommandLine -like "*$Perfil*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 800
$Port = 9333
Start-Process $Fx -ArgumentList @('-no-remote', '-new-instance', '-profile', "`"$Perfil`"", '--remote-debugging-port', "$Port", 'about:blank')
$cred = Import-Clixml (Join-Path $env:USERPROFILE '.dupla\credencial.xml')
$env:DUPLA_EMAIL = $cred.UserName
$env:DUPLA_PASS = $cred.GetNetworkCredential().Password
try { node (Join-Path $PSScriptRoot 'firefox-entrar.mjs') $Port $Ruta; $ok = $LASTEXITCODE -eq 0 } finally { Remove-Item Env:DUPLA_PASS, Env:DUPLA_EMAIL -ErrorAction SilentlyContinue }
if (-not $ok) { throw 'No se pudo iniciar sesión en Firefox.' }
# Espera a que el Firefox con control remoto se cierre del todo y lo abre normal, ya con la sesión guardada.
for ($i = 0; $i -lt 40 -and (Get-CimInstance Win32_Process -Filter "Name='firefox.exe'" | Where-Object { $_.CommandLine -like "*$Perfil*" }); $i++) { Start-Sleep -Milliseconds 500 }
Start-Process $Fx -ArgumentList @('-no-remote', '-new-instance', '-profile', "`"$Perfil`"", "https://dos-espacios-compartido.dos-espacios-ferris.workers.dev/$Ruta")
'Firefox de DUPLA abierto normal, con tu sesión iniciada.'
