<#
 Sincroniza uma pasta local do Painel CGE com o GitHub: toda alteracao vira commit e vai para um ramo proprio (padrao: local/painelcge),
 sem mexer no ramo do site. Fica vigiando a pasta; ao parar de mexer por alguns segundos, envia.
 Uso:
   powershell -ExecutionPolicy Bypass -File sync-local.ps1                 (vigia a pasta e envia sozinho)
   ... -UmaVez                                                              (envia o que mudou e termina)
   ... -Instalar   /   -Remover                                             (abrir sozinho com o Windows, escondido / desfazer)
#>
param(
  [string]$Pasta = 'C:\Users\JETBH\Pictures\PainelCGE1234',
  [string]$Remoto = 'https://github.com/mikaelmagalhaes2001-wq/HUBCGE.git',
  [string]$Ramo = 'local/painelcge',
  [int]$Espera = 30,
  [switch]$UmaVez, [switch]$Instalar, [switch]$Remover
)
$ErrorActionPreference = 'Continue'   # o git escreve mensagens normais na saida de erro; o resultado vale pelo $LASTEXITCODE
$chaveRun = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; $nomeRun = 'PainelCGE-SyncGit'
function Escrever($t, $cor = 'Gray') { Write-Host ((Get-Date).ToString('HH:mm:ss') + '  ' + $t) -ForegroundColor $cor }

if ($Remover) { Remove-ItemProperty -Path $chaveRun -Name $nomeRun -ErrorAction SilentlyContinue; Escrever 'Inicio automatico removido.' 'Yellow'; return }
if ($Instalar) {
  $destino = Join-Path $env:LOCALAPPDATA 'PainelCGE-Sync'; New-Item -ItemType Directory -Force $destino | Out-Null
  Copy-Item $MyInvocation.MyCommand.Path (Join-Path $destino 'sync-local.ps1') -Force
  $cmd = 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + (Join-Path $destino 'sync-local.ps1') + '" -Pasta "' + $Pasta + '" -Ramo "' + $Ramo + '" -Remoto "' + $Remoto + '"'
  New-Item -Force $chaveRun -ErrorAction SilentlyContinue | Out-Null; Set-ItemProperty -Path $chaveRun -Name $nomeRun -Value $cmd
  Escrever 'Instalado: abre sozinho (escondido) quando o Windows iniciar. Rode uma vez sem -Instalar para entrar no GitHub.' 'Green'; return
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Escrever 'Git nao encontrado. Instale com:  winget install --id Git.Git -e' 'Red'; exit 1 }
if (-not (Test-Path $Pasta)) { Escrever "Pasta nao encontrada: $Pasta" 'Red'; exit 1 }
Set-Location $Pasta
function G { & git @args 2>&1 | ForEach-Object { $_.ToString() } }

# primeira vez: cria o repositorio local, aponta para o GitHub e cria o ramo proprio
if (-not (Test-Path (Join-Path $Pasta '.git'))) {
  G init | Out-Null; G checkout -b $Ramo | Out-Null
  G remote add origin $Remoto | Out-Null
  if ($LASTEXITCODE -ne 0) { Escrever 'Nao consegui preparar o repositorio local.' 'Red'; exit 1 }
  Escrever "Repositorio criado em $Pasta (ramo $Ramo)." 'Green'
} else {
  $atual = (G rev-parse --abbrev-ref HEAD) -join ''
  if ($atual -ne $Ramo) { G checkout -B $Ramo | Out-Null }
  if (-not ((G remote) -contains 'origin')) { G remote add origin $Remoto | Out-Null }
}
if (-not ((G config user.name) -join '')) { G config user.name 'Painel CGE (sync local)' | Out-Null }
if (-not ((G config user.email) -join '')) { G config user.email 'painelcge-sync@users.noreply.github.com' | Out-Null }
# o repositorio e PUBLICO: planilhas, exportacoes e executaveis nunca sobem
$ign = Join-Path $Pasta '.gitignore'
$regras = @('*.xlsx', '*.xls', '*.xlsm', '*.csv', '*.zip', '*.7z', '*.exe', '*.dll', '*.log', 'node_modules/', 'Thumbs.db', 'desktop.ini', '.env', '*.pem', '*.key')
$ja = if (Test-Path $ign) { Get-Content $ign } else { @() }
$faltam = $regras | Where-Object { $ja -notcontains $_ }
if ($faltam) { Add-Content -Path $ign -Value $faltam -Encoding ASCII }

function Enviar {
  G add -A | Out-Null
  if (-not ((G status --porcelain) -join '')) { return $false }
  $n = ((G status --porcelain) | Measure-Object).Count
  G commit -m ('Atualizacao local do Painel CGE - ' + (Get-Date).ToString('dd/MM/yyyy HH:mm') + " ($n arquivo(s))") | Out-Null
  for ($t = 1; $t -le 3; $t++) {
    $saida = G push -u origin $Ramo
    if ($LASTEXITCODE -eq 0) { Escrever "Enviado ao GitHub: $n arquivo(s) no ramo $Ramo." 'Green'; return $true }
    Escrever ("Falha ao enviar (tentativa $t): " + (($saida | Select-Object -Last 2) -join ' ')) 'Yellow'; Start-Sleep -Seconds (3 * $t)
  }
  Escrever 'Nao consegui enviar. Confira a internet e o login no GitHub; tento de novo na proxima alteracao.' 'Red'; return $false
}

Escrever "Vigiando $Pasta  ->  $Remoto  (ramo $Ramo)" 'Cyan'
Enviar | Out-Null
if ($UmaVez) { return }

$fsw = New-Object System.IO.FileSystemWatcher $Pasta
$fsw.IncludeSubdirectories = $true; $fsw.EnableRaisingEvents = $true
$fsw.NotifyFilter = [System.IO.NotifyFilters]'FileName, DirectoryName, LastWrite, Size'
$script:ultimo = $null
$aoMudar = { param($s, $e) if ($e.FullPath -notmatch '\\\.git(\\|$)') { $script:ultimo = Get-Date } }
foreach ($ev in 'Changed', 'Created', 'Deleted', 'Renamed') { Register-ObjectEvent $fsw $ev -Action $aoMudar | Out-Null }
Escrever "Pronto. Alteracoes sobem sozinhas $Espera s depois da ultima edicao. (Feche esta janela para parar.)" 'Cyan'
while ($true) {
  Start-Sleep -Seconds 3
  if ($script:ultimo -and ((Get-Date) - $script:ultimo).TotalSeconds -ge $Espera) { $script:ultimo = $null; try { Enviar | Out-Null } catch { Escrever ('Erro: ' + $_.Exception.Message) 'Red' } }
}
