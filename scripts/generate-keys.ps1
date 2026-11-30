# Generates the keys FieldTrack needs for push alerts. No Node.js required.
# Run from the project folder:
#   powershell -ExecutionPolicy Bypass -File scripts\generate-keys.ps1
# Writes keys.local.txt (git-ignored). The private key and push secret go into Supabase
# edge function secrets only; never into the app, a commit, or a chat.
param(
  [string]$OutFile = (Join-Path (Split-Path $PSScriptRoot -Parent) 'keys.local.txt')
)
$ErrorActionPreference = 'Stop'

function ConvertTo-Base64Url([byte[]]$Bytes) {
  [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

if (Test-Path $OutFile) {
  throw "$OutFile already exists. Delete it first only if you want new keys (every phone would need to turn alerts on again)."
}

# P-256 key pair for VAPID (Web Push)
$params = New-Object System.Security.Cryptography.CngKeyCreationParameters
$params.ExportPolicy = [System.Security.Cryptography.CngExportPolicies]::AllowPlaintextExport
# [NullString]::Value, not $null: PowerShell turns $null into "", which would save a named key in Windows' key store.
$key = [System.Security.Cryptography.CngKey]::Create([System.Security.Cryptography.CngAlgorithm]::ECDsaP256, [NullString]::Value, $params)
$blob = $key.Export([System.Security.Cryptography.CngKeyBlobFormat]::EccPrivateBlob)
$key.Dispose()

# Blob layout: 4-byte magic, 4-byte key length, then X, Y and D (32 bytes each)
[byte[]]$x = $blob[8..39]
[byte[]]$y = $blob[40..71]
[byte[]]$d = $blob[72..103]
[byte[]]$publicBytes = @([byte]4) + $x + $y

$public = ConvertTo-Base64Url $publicBytes
$private = ConvertTo-Base64Url $d

$secretBytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($secretBytes)
$rng.Dispose()
$pushSecret = ConvertTo-Base64Url $secretBytes

@"
# FieldTrack keys, generated $(Get-Date -Format 'yyyy-MM-dd HH:mm')
# Public key: .env.local (VITE_VAPID_PUBLIC_KEY) and the edge function secret VAPID_PUBLIC_KEY.
VAPID_PUBLIC_KEY=$public
# Edge function secrets ONLY. Never put these in the app or share them.
VAPID_PRIVATE_KEY=$private
PUSH_SECRET=$pushSecret
"@ | Set-Content -Path $OutFile -Encoding ascii

Write-Host "Saved keys to $OutFile"
Write-Host "Public key (safe to share): $public"
