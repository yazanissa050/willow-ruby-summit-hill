export const DEFAULT_PROGRAM_PATH = "C:\\ProgramData\\Microsoft\\Windows\\app\\mainrev.exe";

export const LOADER_RUN_COMMAND =
  "powershell -NoProfile -ExecutionPolicy Bypass -File .\\latch-loader.ps1";

export type LoaderConfig = {
  name: string;
  ownerId: string;
  version: string;
  hash: string;
  path: string;
};

export function isWindowsExePath(path: string): boolean {
  return /^[A-Za-z]:\\.+\.exe$/i.test(path.trim());
}

function psQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function clean(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}

export function buildLoaderScript(config: LoaderConfig): string {
  const name = psQuote(clean(config.name));
  const ownerId = psQuote(clean(config.ownerId));
  const version = psQuote(clean(config.version) || "1.0");
  const hash = psQuote(clean(config.hash));
  const exe = psQuote(clean(config.path));

  return [
    "# Latch loader",
    "# Checks a KeyAuth license, locks it to this Windows account, then starts the program.",
    "# powershell -NoProfile -ExecutionPolicy Bypass -File .\\latch-loader.ps1",
    "$ErrorActionPreference = 'Stop'",
    `$Name = ${name}`,
    `$OwnerId = ${ownerId}`,
    `$Version = ${version}`,
    `$Hash = ${hash}`,
    `$Exe = ${exe}`,
    '$Api = "https://keyauth.win/api/1.3/"',
    "",
    "function Fail([string]$Message) {",
    "  Write-Host $Message",
    "  exit 1",
    "}",
    "",
    "function Get-LatchHwid {",
    "  try {",
    "    $sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value",
    "  } catch {",
    '    Fail "Could not read the Windows account id."',
    "  }",
    "  if ([string]::IsNullOrWhiteSpace($sid)) {",
    '    Fail "Could not read the Windows account id."',
    "  }",
    "  return $sid",
    "}",
    "",
    "function Invoke-KeyAuth([hashtable]$Fields) {",
    "  try {",
    "    $resp = Invoke-WebRequest -Method Post -Uri $Api -Body $Fields -ContentType 'application/x-www-form-urlencoded' -TimeoutSec 20 -UseBasicParsing",
    "  } catch {",
    '    Fail "Could not reach KeyAuth."',
    "  }",
    "  $text = [string]$resp.Content",
    "  if ($text.Trim() -eq 'KeyAuth_Invalid') { return 'KeyAuth_Invalid' }",
    "  try { return $text | ConvertFrom-Json } catch {",
    '    Fail "KeyAuth returned an unreadable response."',
    "  }",
    "}",
    "",
    "function Get-Message($Response) {",
    "  if ($Response -eq 'KeyAuth_Invalid') {",
    '    return "This application does not exist. Check the name and owner ID."',
    "  }",
    "  if ($null -ne $Response.message -and -not [string]::IsNullOrWhiteSpace([string]$Response.message)) {",
    "    return [string]$Response.message",
    "  }",
    '  return "KeyAuth rejected the request."',
    "}",
    "",
    "function Test-Ok($Response) {",
    "  if ($null -eq $Response -or $Response -is [string]) { return $false }",
    "  return ($Response.success -eq $true)",
    "}",
    "",
    "if ($Exe -notmatch '^[A-Za-z]:\\\\.+\\.exe$') {",
    '  Fail "Program path must be a local .exe file."',
    "}",
    "",
    '$Key = (Read-Host "License key").Trim()',
    'if ([string]::IsNullOrWhiteSpace($Key)) { Fail "Enter a license key." }',
    "",
    "$Hwid = Get-LatchHwid",
    'Write-Host "Hardware id: $Hwid"',
    "",
    "$InitBody = @{ type = 'init'; name = $Name; ownerid = $OwnerId; version = $Version }",
    "if (-not [string]::IsNullOrWhiteSpace($Hash)) { $InitBody.hash = $Hash }",
    "$Init = Invoke-KeyAuth $InitBody",
    "if (-not (Test-Ok $Init)) { Fail (Get-Message $Init) }",
    "if ([string]::IsNullOrWhiteSpace([string]$Init.sessionid)) {",
    '  Fail "KeyAuth did not return a session."',
    "}",
    "",
    "$LicBody = @{ type = 'license'; name = $Name; ownerid = $OwnerId; sessionid = [string]$Init.sessionid; key = $Key; hwid = $Hwid }",
    "$Lic = Invoke-KeyAuth $LicBody",
    "if (-not (Test-Ok $Lic)) {",
    "  $Message = Get-Message $Lic",
    "  if ($Message -match '2fa') {",
    '    $Code = (Read-Host "2FA code").Trim()',
    "    $LicBody.code = $Code",
    "    $Lic = Invoke-KeyAuth $LicBody",
    "    if (-not (Test-Ok $Lic)) { Fail (Get-Message $Lic) }",
    "  } else {",
    "    Fail $Message",
    "  }",
    "}",
    "",
    "if (-not (Test-Path -LiteralPath $Exe)) {",
    '  Fail "License accepted, but the program is not at $Exe"',
    "}",
    "",
    "$Dir = Split-Path -Parent $Exe",
    "try {",
    "  Start-Process -FilePath $Exe -WorkingDirectory $Dir",
    "} catch {",
    '  Fail "License accepted, but the program did not start."',
    "}",
    'Write-Host "License accepted. Started the program."',
    "",
  ].join("\r\n");
}

export function downloadLoader(config: LoaderConfig): void {
  const script = buildLoaderScript(config);
  const blob = new Blob(["\uFEFF" + script], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "latch-loader.ps1";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
