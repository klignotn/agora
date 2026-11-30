# Gera as chaves das notificações no celular (Web Push). Rode uma vez, no PowerShell:
#   powershell -ExecutionPolicy Bypass -File scripts\gerar-chaves-push.ps1
#
# Para onde vai cada valor:
#   VAPID_PUBLIC_KEY   -> config.js (vapidPublicKey) e segredo da Edge Function enviar-push
#   VAPID_PRIVATE_KEY  -> só no segredo da Edge Function enviar-push (nunca no repositório)
#   PUSH_CRON_SECRET   -> segredo da Edge Function enviar-push e, no SQL Editor:
#                         select vault.create_secret('<PUSH_CRON_SECRET>', 'push_cron_secret');
# Trocar o par VAPID depois desliga as notificações de quem já tinha ligado (precisam ligar de novo).

$ErrorActionPreference = 'Stop'

function ConvertTo-Base64Url([byte[]]$bytes) {
  [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

$ec = [System.Security.Cryptography.ECDsa]::Create([System.Security.Cryptography.ECCurve+NamedCurves]::nistP256)
$p = $ec.ExportParameters($true)
$publica = [byte[]](@([byte]4) + $p.Q.X + $p.Q.Y)
if ($publica.Length -ne 65 -or $p.D.Length -ne 32) { throw 'Chave gerada com tamanho inesperado. Rode de novo.' }

$segredo = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($segredo)

[pscustomobject]@{
  VAPID_PUBLIC_KEY  = ConvertTo-Base64Url $publica
  VAPID_PRIVATE_KEY = ConvertTo-Base64Url $p.D
  PUSH_CRON_SECRET  = ConvertTo-Base64Url $segredo
} | Format-List
