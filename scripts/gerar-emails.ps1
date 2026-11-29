# Gera os modelos de e-mail do Supabase Auth (pasta supabase/templates) a partir de um layout único.
# Uso: powershell -File scripts/gerar-emails.ps1
# Depois, cole cada .html em Supabase > Authentication > Emails > Templates (o assunto está em ASSUNTOS.md).
# Variáveis do Supabase usadas: {{ .ConfirmationURL }}, {{ .Token }}, {{ .Email }}, {{ .NewEmail }}, {{ .Data.name }}.
$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot
$destino = Join-Path $raiz "supabase\templates"
New-Item -ItemType Directory -Force $destino | Out-Null

$SITE = "https://novaagora.org"
$saudacao = 'Olá{{ if .Data.name }}, {{ .Data.name }}{{ end }}.'

function Botao($texto) {
@"
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:32px 0 8px;">
  <tr><td bgcolor="#C9A45A" style="border-radius:3px;">
    <a href="{{ .ConfirmationURL }}" target="_blank" style="display:inline-block;padding:15px 30px;font-family:'Inter',system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;font-weight:600;line-height:1;color:#0D0E18;text-decoration:none;letter-spacing:.02em;border-radius:3px;">$texto</a>
  </td></tr>
</table>
<p style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#8F8B84;">Se o botão não abrir, copie este endereço no navegador:<br><a href="{{ .ConfirmationURL }}" style="color:#C9A45A;word-break:break-all;">{{ .ConfirmationURL }}</a></p>
"@
}

function Codigo {
@"
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px;">
  <tr><td style="padding:16px 28px;border:1px solid #3A3524;border-radius:3px;background:#0D0E18;font-family:'Cormorant Garamond',Garamond,Georgia,serif;font-size:36px;letter-spacing:.32em;color:#D8B56C;">{{ .Token }}</td></tr>
</table>
"@
}

function Layout($previa, $selo, $titulo, $corpo, $nota) {
@"
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="supported-color-schemes" content="dark light">
<title>Ágora</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500&family=Inter:wght@400;600&display=swap');
  @media (max-width: 600px) { .cartao { padding: 36px 24px !important; } .titulo { font-size: 28px !important; } }
  a { color: #C9A45A; }
</style>
</head>
<body style="margin:0;padding:0;background:#0D0E18;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#0D0E18;">$previa&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0D0E18" style="background:#0D0E18;">
  <tr><td align="center" style="padding:40px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
      <tr><td align="center" style="padding:0 0 28px;">
        <a href="$SITE" target="_blank" style="text-decoration:none;">
          <img src="$SITE/img/sigilo-email.png" width="48" height="68" alt="" style="display:block;border:0;margin:0 auto 14px;">
          <span style="font-family:'Cormorant Garamond',Garamond,Georgia,serif;font-size:15px;letter-spacing:.42em;color:#C9A45A;text-transform:uppercase;">&Aacute;gora</span>
        </a>
      </td></tr>
      <tr><td class="cartao" bgcolor="#141626" style="background:#141626;border:1px solid #262838;border-top:2px solid #C9A45A;border-radius:3px;padding:48px 44px;font-family:'Inter',system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">
        <p style="margin:0 0 14px;font-size:12px;letter-spacing:.24em;text-transform:uppercase;color:#C9A45A;">$selo</p>
        <h1 class="titulo" style="margin:0 0 24px;font-family:'Cormorant Garamond',Garamond,Georgia,serif;font-weight:500;font-size:34px;line-height:1.15;color:#EDE7D9;">$titulo</h1>
        <div style="font-size:16px;line-height:1.65;color:#C2BDB2;">
$corpo
        </div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:36px 0 0;"><tr><td style="border-top:1px solid #262838;padding-top:20px;font-size:13px;line-height:1.6;color:#8F8B84;">$nota</td></tr></table>
      </td></tr>
      <tr><td align="center" style="padding:28px 12px 0;font-family:'Inter',system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:12px;line-height:1.7;color:#77746F;">
        <span style="font-family:'Cormorant Garamond',Garamond,Georgia,serif;font-size:16px;font-style:italic;color:#A8A397;">Muitos caminhos, uma mesma noite.</span><br>
        &Aacute;gora &middot; escola livre de filosofia, religi&otilde;es e esoterismo<br>
        <a href="$SITE" target="_blank" style="color:#A8A397;text-decoration:none;">novaagora.org</a> &middot; Este &eacute; um e-mail autom&aacute;tico; as respostas n&atilde;o s&atilde;o lidas.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>
"@
}

function P($t) { "          <p style=`"margin:0 0 14px;`">$t</p>" }

$modelos = [ordered]@{
  "confirmacao" = @{
    assunto = "Confirme seu e-mail · Ágora"
    painel  = "Confirm signup"
    # Quem sai da fila de cadastro (user_metadata.criar_senha) recebe este mesmo modelo: "sua vaga chegou".
    html    = Layout '{{ if .Data.criar_senha }}Sua vaga na Ágora chegou: abra o link e escolha sua senha.{{ else }}Falta um passo: confirme seu e-mail e a porta se abre.{{ end }}' "A porta" '{{ if .Data.criar_senha }}Sua vaga chegou{{ else }}Falta um passo para entrar{{ end }}' (
      (P $saudacao) + "`n" +
      '{{ if .Data.criar_senha }}' + "`n" +
      (P "Chegou a sua vez na fila da Ágora. Abra o link abaixo para entrar e escolher a senha da sua conta: as leituras, o diário e a escada dos graus esperam por você.") + "`n" +
      (Botao "Entrar e criar minha senha") + "`n" +
      '{{ else }}' + "`n" +
      (P "Recebemos seu cadastro na Ágora. Confirme que este endereço é seu e a porta se abre: as leituras, o diário e a escada dos graus esperam por você.") + "`n" +
      (Botao "Confirmar meu e-mail") + "`n" +
      '{{ end }}'
    ) '{{ if .Data.criar_senha }}O link vale por pouco tempo. Se ele expirar, entre em novaagora.org/entrar.html e use “Esqueci minha senha” com este e-mail.{{ else }}Se você não se cadastrou na Ágora, ignore esta mensagem. Nada acontece sem a confirmação.{{ end }}'
  }
  "convite" = @{
    assunto = "Um convite para a Ágora"
    painel  = "Invite user"
    html    = Layout "Você recebeu um convite para entrar na Ágora." "Convite" "Um lugar foi guardado para você" (
      (P $saudacao) + "`n" + (P "Você recebeu um convite para a Ágora, escola livre de filosofia, religiões e esoterismo. Aceite para criar sua senha e entrar.") + "`n" + (Botao "Aceitar o convite")
    ) "Se você não esperava este convite, pode ignorar a mensagem com tranquilidade."
  }
  "link-magico" = @{
    assunto = "Seu link de entrada · Ágora"
    painel  = "Magic Link"
    html    = Layout "Use este link para entrar na sua conta da Ágora." "Entrada" "Entre na Ágora" (
      (P $saudacao) + "`n" + (P "Use o botão abaixo para entrar na sua conta, sem senha. O link é pessoal e vale por pouco tempo.") + "`n" + (Botao "Entrar agora")
    ) "Se você não pediu para entrar, ignore esta mensagem. Ninguém entra na sua conta sem este link."
  }
  "troca-email" = @{
    assunto = "Confirme seu novo e-mail · Ágora"
    painel  = "Change Email Address"
    html    = Layout "Confirme a troca do e-mail da sua conta na Ágora." "Sua conta" "Confirme o novo e-mail" (
      (P $saudacao) + "`n" + (P "Você pediu para trocar o e-mail da sua conta de <strong style=`"color:#EDE7D9;font-weight:600;`">{{ .Email }}</strong> para <strong style=`"color:#EDE7D9;font-weight:600;`">{{ .NewEmail }}</strong>.") + "`n" + (Botao "Confirmar o novo e-mail")
    ) "Se não foi você, ignore esta mensagem e troque sua senha. O e-mail da conta só muda com a confirmação."
  }
  # Membros importados do Primeiro Selo (user_metadata.primeiro_acesso = true) recebem este mesmo
  # e-mail como boas-vindas: a conta já existe e só falta criar a senha.
  "redefinir-senha" = @{
    assunto = "Sua senha da Ágora"
    painel  = "Reset Password"
    html    = Layout '{{ if .Data.primeiro_acesso }}Sua conta na Ágora está pronta: só falta criar sua senha.{{ else }}Escolha uma nova senha para sua conta da Ágora.{{ end }}' '{{ if .Data.primeiro_acesso }}Primeiro Selo{{ else }}Segurança{{ end }}' '{{ if .Data.primeiro_acesso }}Sua porta já está aberta{{ else }}Uma nova senha{{ end }}' (
      (P $saudacao) + "`n" +
      '{{ if .Data.primeiro_acesso }}' + "`n" +
      (P "Você esteve conosco na noite do Primeiro Selo, e sua conta na Ágora já foi criada com o grau que corresponde ao seu caminho até aqui.") + "`n" +
      (P "Para entrar, crie sua senha pelo botão abaixo. Depois, é só usar o e-mail <strong style=`"color:#EDE7D9;font-weight:600;`">{{ .Email }}</strong> e essa senha em novaagora.org.") + "`n" +
      (Botao "Criar minha senha") + "`n" +
      '{{ else }}' + "`n" +
      (P "Recebemos um pedido para redefinir a senha da conta <strong style=`"color:#EDE7D9;font-weight:600;`">{{ .Email }}</strong>. Se foi você, escolha a nova senha pelo botão abaixo.") + "`n" +
      (Botao "Criar nova senha") + "`n" +
      '{{ end }}'
    ) '{{ if .Data.primeiro_acesso }}O link vale por pouco tempo. Se ele expirar, entre em novaagora.org/entrar.html e use “Esqueci minha senha” com este e-mail.{{ else }}Se você não pediu, ignore esta mensagem: sua senha atual continua valendo.{{ end }}'
  }
  "reautenticacao" = @{
    assunto = "Seu código de confirmação · Ágora"
    painel  = "Reauthentication"
    html    = Layout "Seu código para confirmar uma ação na Ágora." "Confirmação" "Seu código" (
      (P $saudacao) + "`n" + (P "Para confirmar esta ação na sua conta, digite o código abaixo na Ágora.") + "`n" + (Codigo)
    ) "O código vale por pouco tempo. Se não foi você, troque sua senha."
  }
}

$enc = New-Object System.Text.UTF8Encoding $false
$lista = @("# Assuntos dos e-mails do Supabase Auth", "", "| Modelo no painel | Arquivo | Assunto |", "|---|---|---|")
foreach ($k in $modelos.Keys) {
  $m = $modelos[$k]
  [IO.File]::WriteAllText((Join-Path $destino "$k.html"), $m.html, $enc)
  $lista += "| $($m.painel) | $k.html | $($m.assunto) |"
}
[IO.File]::WriteAllText((Join-Path $destino "ASSUNTOS.md"), ($lista -join "`n") + "`n", $enc)
"Gerados: $($modelos.Keys -join ', ')"
