@echo off
rem PZ Manager demo local launcher: starts a static server and opens the browser.
rem Close this window to stop the server.
cd /d "%~dp0"
rem Anti-footgun: this file is copied VERBATIM into the built demo folder and is the
rem ready-to-run launcher there. If it is double-clicked from the SOURCE folder (demo\),
rem the static server would hand raw un-compiled .tsx to the browser as
rem application/octet-stream and the module load fails. Detect that and redirect.
if exist "%~dp0main.tsx" (
  echo [PZ Manager demo] This launcher is inside the SOURCE folder and cannot run raw TypeScript.
  echo.
  echo   Open the READY-TO-RUN launcher instead:  docs\promo\release-page\demo\  (the .bat inside it)
  echo   Or rebuild first:  npx vite build --config vite.demo.config.ts
  echo.
  pause
  exit /b 1
)
start "" "http://127.0.0.1:10086/"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = (Get-Location).Path;" ^
  "$listener = New-Object System.Net.HttpListener;" ^
  "$listener.Prefixes.Add('http://127.0.0.1:10086/');" ^
  "$listener.Start();" ^
  "Write-Host 'PZ Manager demo running at http://127.0.0.1:10086/ - close this window to stop.';" ^
  "$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript'; '.css'='text/css'; '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.svg'='image/svg+xml'; '.woff2'='font/woff2'; '.mp3'='audio/mpeg'; '.json'='application/json'; '.ico'='image/x-icon' };" ^
  "while ($listener.IsListening) {" ^
  "  $ctx = $listener.GetContext();" ^
  "  $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/');" ^
  "  if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' };" ^
  "  $file = Join-Path $root $rel;" ^
  "  if (Test-Path $file -PathType Leaf) {" ^
  "    $bytes = [System.IO.File]::ReadAllBytes($file);" ^
  "    $ext = [System.IO.Path]::GetExtension($file).ToLower();" ^
  "    $type = $mime[$ext]; if (-not $type) { $type = 'application/octet-stream' };" ^
  "    $ctx.Response.ContentType = $type;" ^
  "    $ctx.Response.ContentLength64 = $bytes.Length;" ^
  "    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length);" ^
  "  } else { $ctx.Response.StatusCode = 404 };" ^
  "  $ctx.Response.Close();" ^
  "}"
