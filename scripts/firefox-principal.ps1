# Inicia sesión en DUPLA dentro de TU Firefox de siempre (perfil principal) y te deja DUPLA en una pestaña, con tus pestañas restauradas.
# Firefox se reinicia dos veces (entrar con control remoto y volver a abrirlo normal). Uso: npm run firefox:principal
param([string]$Ruta = '#/inicio')
$ErrorActionPreference = 'Stop'
$Url = 'https://dos-espacios-compartido.dos-espacios-ferris.workers.dev'
$Fx = "$env:ProgramFiles\Mozilla Firefox\firefox.exe"
$ini = Get-Content "$env:APPDATA\Mozilla\Firefox\profiles.ini" -Raw
$rel = ([regex]::Matches($ini, '(?ms)^\[Install[^\]]*\]\s*Default=([^\r\n]+)') | Select-Object -First 1).Groups[1].Value
if (-not $rel) { $rel = (Get-ChildItem "$env:APPDATA\Mozilla\Firefox\Profiles" -Directory | Where-Object Name -like '*default-release*' | Select-Object -First 1 | ForEach-Object { 'Profiles/' + $_.Name }) }
$Perfil = Join-Path "$env:APPDATA\Mozilla\Firefox" ($rel -replace '/', '\')
$Prefs = Join-Path $Perfil 'prefs.js'
$abiertos = { Get-CimInstance Win32_Process -Filter "Name='firefox.exe'" | Where-Object { $_.CommandLine -notlike '*\.dupla\firefox*' -and $_.CommandLine -notlike '*-contentproc*' } }
function Cerrar {
  Add-Type -Namespace U -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);' -ErrorAction SilentlyContinue
  foreach ($p in (& $abiertos)) { $h = (Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue).MainWindowHandle; if ($h -and $h -ne 0) { [U.W]::PostMessage($h, 0x10, 0, 0) | Out-Null } }
  for ($i = 0; $i -lt 40 -and (& $abiertos); $i++) { Start-Sleep -Milliseconds 500; foreach ($p in (& $abiertos)) { $h = (Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue).MainWindowHandle; if ($h -and $h -ne 0) { [U.W]::PostMessage($h, 0x10, 0, 0) | Out-Null } } }
  if (& $abiertos) { throw 'Firefox no se ha cerrado (¿hay una ventana preguntando algo?). Ciérralo tú y vuelve a lanzarlo.' }
}
function RestaurarUnaVez { Add-Content -LiteralPath $Prefs -Value 'user_pref("browser.sessionstore.resume_session_once", true);' -Encoding UTF8 }
if (& $abiertos) { Cerrar }
RestaurarUnaVez
$Port = 9334
Start-Process $Fx -ArgumentList @('-profile', "`"$Perfil`"", '--remote-debugging-port', "$Port")
$cred = Import-Clixml (Join-Path $env:USERPROFILE '.dupla\credencial.xml')
$env:DUPLA_EMAIL = $cred.UserName; $env:DUPLA_PASS = $cred.GetNetworkCredential().Password
try { node (Join-Path $PSScriptRoot 'firefox-entrar.mjs') $Port $Ruta; $ok = $LASTEXITCODE -eq 0 } finally { Remove-Item Env:DUPLA_PASS, Env:DUPLA_EMAIL -ErrorAction SilentlyContinue }
if (-not $ok) { throw 'No se pudo iniciar sesión en tu Firefox.' }
for ($i = 0; $i -lt 40 -and (& $abiertos); $i++) { Start-Sleep -Milliseconds 500 }
RestaurarUnaVez
Start-Process $Fx -ArgumentList @('-profile', "`"$Perfil`"")
'Tu Firefox está abierto normal, con tus pestañas y DUPLA con la sesión iniciada.'
