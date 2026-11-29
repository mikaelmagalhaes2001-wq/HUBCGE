<# : bloco do cmd (o PowerShell le este mesmo arquivo; para ele, este bloco e um comentario)
@echo off
title Ponte do Sorter - ligacao com o site (Hub CGE)
rem RODE UMA VEZ. Liga o SITE do Hub CGE ao sorter (10.1.164.9) por este computador, usando o Tailscale
rem que ja esta conectado (app Ponte do Sorter - Casa). Fica instalado: abre escondido sempre que o Windows inicia.
rem Nao precisa de administrador. Para remover: PONTE-SITE.cmd remover
set "MODO=instalar"
if /i "%~1"=="remover" set "MODO=remover"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$modo='%MODO%'; $origem='%~f0'; iex ([IO.File]::ReadAllText($origem))"
echo.
echo Aperte uma tecla para fechar.
pause >nul
exit /b
#>

$pasta = Join-Path $env:LOCALAPPDATA 'PonteSorterCasa'
$script = Join-Path $pasta 'ponte-site.ps1'
$nomeInicio = 'PonteSorterSite'
$chaveRun = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$comando = 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $script + '"'

function Parar-Copias {
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine -like '*ponte-site.ps1*' } |
    ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch { } }
  # qualquer outro programa (copia antiga, app da casa) segurando a porta 8790 tambem e encerrado
  try {
    Get-NetTCPConnection -LocalPort 8790 -State Listen -ErrorAction Stop |
      ForEach-Object { try { Stop-Process -Id $_.OwningProcess -Force -ErrorAction Stop } catch { } }
  } catch {
    foreach ($l in (netstat -ano | Select-String ':8790\s.*LISTENING')) { $id = ($l.ToString().Trim() -split '\s+')[-1]; try { Stop-Process -Id ([int]$id) -Force -ErrorAction Stop } catch { } }
  }
}

if ($modo -eq 'instalar') {
  Write-Host ''
  Write-Host '  PONTE DO SORTER - LIGACAO COM O SITE (Hub CGE)' -ForegroundColor Cyan
  Write-Host '  -----------------------------------------------'
  New-Item -ItemType Directory -Force $pasta | Out-Null
  [IO.File]::WriteAllText($script, [IO.File]::ReadAllText($origem))
  New-Item -Force $chaveRun -ErrorAction SilentlyContinue | Out-Null
  Set-ItemProperty -Path $chaveRun -Name $nomeInicio -Value $comando
  Write-Host '  Instalado: abre sozinho (escondido) sempre que o Windows iniciar.'
  # o app Ponte do Sorter - Casa 1.3 tambem usa a porta 8790 (e abre escondido com o Windows): sai da frente
  $app = Get-Process -Name PonteSorterCasa -ErrorAction SilentlyContinue
  if ($app) { $app | Stop-Process -Force -ErrorAction SilentlyContinue; Write-Host '  App Ponte do Sorter - Casa encerrado (a ligacao com o site agora e feita por este arquivo).' }
  Remove-ItemProperty -Path $chaveRun -Name 'PonteSorterCasa' -ErrorAction SilentlyContinue
  Parar-Copias
  Start-Sleep -Milliseconds 800
  Start-Process powershell.exe -WindowStyle Hidden -ArgumentList '-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', "`"$script`""
  $arq = Join-Path $pasta 'chave-do-site.txt'; $r = $null
  for ($i = 0; $i -lt 30 -and -not $r; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Path $arq) { try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:8790/__ping' -Headers @{ 'x-hub-chave' = (Get-Content $arq -Raw).Trim() } -TimeoutSec 10 } catch { } }
  }
  if (-not $r) {
    Write-Host '  A ligacao nao respondeu na porta 8790.' -ForegroundColor Red
    Write-Host '  Se o app Ponte do Sorter - Casa 1.3 estiver aberto, ele ja usa essa porta (e ja faz a ligacao).'
    return
  }
  $chave = (Get-Content $arq -Raw).Trim()
  Write-Host "  Versao da ligacao: $($r.versao)"
  if ($r.versao -ne '1.4.1') {
    Write-Host '  ATENCAO: ainda e uma versao antiga na porta 8790.' -ForegroundColor Red
    try { $d = Get-NetTCPConnection -LocalPort 8790 -State Listen -ErrorAction Stop | Select-Object -First 1; $pr = Get-Process -Id $d.OwningProcess; Write-Host "  Quem esta segurando a porta: $($pr.ProcessName) (PID $($pr.Id)) $($pr.Path)" -ForegroundColor Red } catch { }
    Write-Host '  Feche esse programa (Gerenciador de Tarefas) e rode este arquivo de novo.' -ForegroundColor Red
  }
  $copiou = $false; try { Set-Clipboard -Value $chave; $copiou = $true } catch { }
  Write-Host '  Ligacao ativa em http://127.0.0.1:8790' -ForegroundColor Green
  if ($r.respostaSorter -like 'HTTP*') { Write-Host "  Sorter respondendo pelo Tailscale ($($r.respostaSorter))." -ForegroundColor Green }
  else { Write-Host "  Atencao: o sorter nao respondeu ($($r.respostaSorter)). Confira se o Tailscale esta conectado (app Ponte do Sorter - Casa)." -ForegroundColor Yellow }
  Write-Host ''
  Write-Host '  FALTA SO UMA VEZ, NO SITE: modulo Token > Ponte do sorter'
  Write-Host '    Endereco: http://127.0.0.1:8790'
  Write-Host "    Chave:    $chave" -ForegroundColor Green
  if ($copiou) { Write-Host '    (a chave ja foi copiada: e so colar no site e clicar em Salvar e testar)' }
  Write-Host ''
  Write-Host '  Pode fechar esta janela: a ligacao continua rodando escondida.'
  return
}

if ($modo -eq 'remover') {
  Remove-ItemProperty -Path $chaveRun -Name $nomeInicio -ErrorAction SilentlyContinue
  Parar-Copias
  Remove-Item $script -Force -ErrorAction SilentlyContinue
  Write-Host '  Ligacao com o site removida deste computador (a chave fica guardada para uma futura instalacao).' -ForegroundColor Yellow
  return
}

# ---- modo servico (sem $modo): roda escondido, aberto pelo Windows ou pelo instalador
$codigo = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

public static class PonteSite
{
    public const string Versao = "1.4.1";
    public static volatile bool Ativa;
    public static string Falha = "";
    public static Action<string> Registro;
    static string sorterBase, chave;
    static readonly CookieContainer Cookies = new CookieContainer();
    static TcpListener ouvinte;

    static string PastaDados()
    {
        string p = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PonteSorterCasa");
        Directory.CreateDirectory(p); return p;
    }
    public static string Chave()
    {
        if (chave != null) return chave;
        string arq = Path.Combine(PastaDados(), "chave-do-site.txt");
        try { if (File.Exists(arq)) { string t = File.ReadAllText(arq).Trim(); if (t.Length >= 16) { chave = t; return chave; } } } catch { }
        byte[] b = new byte[18];
        using (RNGCryptoServiceProvider r = new RNGCryptoServiceProvider()) r.GetBytes(b);
        chave = Convert.ToBase64String(b).Replace('+', '-').Replace('/', '_').TrimEnd('=');
        try { File.WriteAllText(arq, chave); } catch { }
        return chave;
    }
    // ---- sessao do sorter guardada em arquivo (o login feito pela ponte vale tambem depois de reiniciar o computador)
    static string ArqSessao() { return Path.Combine(PastaDados(), "sessao-sorter.txt"); }
    static readonly object travaSessao = new object();
    static void CarregarSessao()
    {
        try
        {
            if (!File.Exists(ArqSessao())) return;
            Uri u = new Uri(sorterBase + "/");
            foreach (string l in File.ReadAllLines(ArqSessao()))
            {
                string[] c = l.Split('\t'); if (c.Length < 2 || c[0].Length == 0) continue;
                Cookie k = new Cookie(c[0], c[1], "/", u.Host);
                long ticks; if (c.Length > 2 && long.TryParse(c[2], out ticks) && ticks > 0) { k.Expires = new DateTime(ticks, DateTimeKind.Utc); if (k.Expires < DateTime.UtcNow) continue; }
                Cookies.Add(u, k);
            }
        }
        catch { }
    }
    static void GuardarSessao()
    {
        try
        {
            StringBuilder t = new StringBuilder();
            foreach (Cookie k in Cookies.GetCookies(new Uri(sorterBase + "/")))
                t.Append(k.Name).Append('\t').Append(k.Value).Append('\t').Append(k.Expires == DateTime.MinValue ? 0 : k.Expires.ToUniversalTime().Ticks).Append("\r\n");
            lock (travaSessao) File.WriteAllText(ArqSessao(), t.ToString());
        }
        catch { }
    }
    static void Log(string t) { Action<string> r = Registro; if (r != null) r(t); else Console.WriteLine(DateTime.Now.ToString("HH:mm:ss") + "  " + t); }

    public static void Iniciar(int porta, string sorter)
    {
        if (ouvinte != null) return;
        sorterBase = "http://" + sorter;
        Chave();
        CarregarSessao();
        ServicePointManager.DefaultConnectionLimit = 32;
        try
        {
            ouvinte = new TcpListener(IPAddress.Loopback, porta);
            ouvinte.Start();
            Ativa = true;
            Thread t = new Thread(Aceitar); t.IsBackground = true; t.Name = "ponte-site"; t.Start();
            Log("Ligacao com o site ativa em http://127.0.0.1:" + porta + ".");
        }
        catch (Exception e)
        {
            Ativa = false; Falha = e.Message; ouvinte = null;
            Log("Nao consegui abrir a ligacao com o site na porta " + porta + ": " + e.Message + " (outro programa usando a porta?)");
        }
    }
    static void Aceitar()
    {
        while (true)
        {
            TcpClient c;
            try { c = ouvinte.AcceptTcpClient(); }
            catch (Exception e) { Ativa = false; Falha = e.Message; return; }
            ThreadPool.QueueUserWorkItem(delegate { try { Atender(c); } catch { } finally { try { c.Close(); } catch { } } });
        }
    }

    // ---- HTTP: le um pedido (cabecalhos + corpo por Content-Length) e responde fechando a conexao
    static int Achar(byte[] b, int n)
    {
        for (int i = 3; i < n; i++) if (b[i - 3] == 13 && b[i - 2] == 10 && b[i - 1] == 13 && b[i] == 10) return i + 1;
        return -1;
    }
    static void Atender(TcpClient c)
    {
        c.ReceiveTimeout = 30000; c.SendTimeout = 30000;
        NetworkStream s = c.GetStream();
        byte[] buf = new byte[65536]; int n = 0, fim = -1;
        while (fim < 0)
        {
            if (n == buf.Length) { Responder(s, 431, "text/plain", Encoding.UTF8.GetBytes("cabecalho grande demais"), null); return; }
            int r = s.Read(buf, n, buf.Length - n); if (r <= 0) return; n += r; fim = Achar(buf, n);
        }
        string[] linhas = Encoding.ASCII.GetString(buf, 0, fim).Split(new string[] { "\r\n" }, StringSplitOptions.None);
        string[] pl = linhas[0].Split(' ');
        if (pl.Length < 2) return;
        string metodo = pl[0].ToUpperInvariant(), alvo = pl[1];
        Dictionary<string, string> h = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (int i = 1; i < linhas.Length; i++) { int d = linhas[i].IndexOf(':'); if (d > 0) h[linhas[i].Substring(0, d).Trim()] = linhas[i].Substring(d + 1).Trim(); }
        int tam = 0; string v;
        if (h.TryGetValue("Content-Length", out v)) int.TryParse(v, out tam);
        if (tam < 0 || tam > 8 * 1024 * 1024) { Responder(s, 413, "text/plain", Encoding.UTF8.GetBytes("corpo grande demais"), null); return; }
        byte[] corpo = new byte[tam]; int ja = Math.Min(n - fim, tam);
        Buffer.BlockCopy(buf, fim, corpo, 0, ja);
        while (ja < tam) { int r = s.Read(corpo, ja, tam - ja); if (r <= 0) return; ja += r; }

        string origem; h.TryGetValue("Origin", out origem);
        Dictionary<string, string> cors = new Dictionary<string, string>();
        if (!string.IsNullOrEmpty(origem))
        {
            cors["Access-Control-Allow-Origin"] = origem; cors["Vary"] = "Origin";
            cors["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
            cors["Access-Control-Allow-Headers"] = "content-type, x-requested-with, x-hub-chave, x-sorter-base";
            cors["Access-Control-Allow-Private-Network"] = "true"; cors["Access-Control-Max-Age"] = "600";
        }
        if (metodo == "OPTIONS") { Responder(s, 204, null, null, cors); return; }
        // Telas do proprio sorter (para entrar com usuario e senha): http://127.0.0.1:<porta>/ no navegador deste computador.
        // Sem chave, mas so quando a pessoa digitou o endereco ou navegou dentro dele (Sec-Fetch-Site none/same-origin).
        string sfs; h.TryGetValue("Sec-Fetch-Site", out sfs);
        string cam0 = alvo.Split('?')[0];
        if (!cam0.StartsWith("/__"))
        {
            if (sfs != null && sfs != "none" && sfs != "same-origin") { Responder(s, 403, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Abra este endereco digitando na barra do navegador."), null); return; }
            if (cam0.StartsWith("/sortercmd", StringComparison.OrdinalIgnoreCase)) { Responder(s, 403, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("A ponte so consulta: comandos do sorter sao bloqueados."), null); return; }
            Navegar(s, metodo, alvo, h, corpo);
            return;
        }
        string dada; h.TryGetValue("x-hub-chave", out dada);
        if (alvo.StartsWith("/__diag?"))
        {
            Match mc = Regex.Match(alvo, "[?&]chave=([^&]+)");
            if (!mc.Success || !Iguais(Uri.UnescapeDataString(mc.Groups[1].Value), Chave())) { Responder(s, 401, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Use: http://127.0.0.1:" + ((IPEndPoint)ouvinte.LocalEndpoint).Port + "/__diag?chave=SUA_CHAVE"), null); return; }
            Responder(s, 200, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes(Diagnostico()), null);
            return;
        }
        if (!Iguais(dada ?? "", Chave())) { Json(s, 401, "{\"code\":401,\"msg\":\"Chave da ponte do sorter errada ou ausente. Copie no app Ponte do Sorter - Casa (botao Copiar chave do site) e cole no site: modulo Token > Ponte do sorter.\"}", cors); return; }

        int q = alvo.IndexOf('?'); string caminho = q >= 0 ? alvo.Substring(0, q) : alvo, busca = q >= 0 ? alvo.Substring(q) : "";
        if (caminho == "/__ping")
        {
            string resp = "sem resposta";
            try
            {
                HttpWebRequest p = (HttpWebRequest)WebRequest.Create(sorterBase + "/"); p.Timeout = 6000; p.AllowAutoRedirect = false;
                using (HttpWebResponse w = Obter(p)) resp = "HTTP " + (int)w.StatusCode;
            }
            catch (Exception e) { resp = e.Message; }
            Json(s, 200, "{\"ok\":true,\"versao\":\"" + Versao + "\",\"sorter\":\"" + sorterBase + "\",\"respostaSorter\":\"" + resp.Replace("\\", "/").Replace("\"", "'") + "\"}", cors);
            return;
        }
        if (!caminho.StartsWith("/__s/")) { Json(s, 404, "{\"code\":404,\"msg\":\"Caminho desconhecido.\"}", cors); return; }
        string noSorter = caminho.Substring(4) + busca;
        if (noSorter.StartsWith("/sortercmd", StringComparison.OrdinalIgnoreCase)) { Json(s, 403, "{\"code\":403,\"msg\":\"A ponte so consulta: comandos do sorter sao bloqueados.\"}", cors); return; }
        if (metodo != "GET" && metodo != "POST") { Json(s, 405, "{\"code\":405,\"msg\":\"So GET e POST.\"}", cors); return; }

        try
        {
            HttpWebRequest pedido = (HttpWebRequest)WebRequest.Create(sorterBase + noSorter);
            pedido.Method = metodo; pedido.Timeout = 30000; pedido.ReadWriteTimeout = 30000; pedido.AllowAutoRedirect = metodo == "GET";
            pedido.CookieContainer = Cookies; pedido.KeepAlive = true;
            pedido.Accept = h.TryGetValue("Accept", out v) ? v : "*/*";
            pedido.Headers["X-Requested-With"] = h.TryGetValue("X-Requested-With", out v) ? v : "XMLHttpRequest";
            pedido.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
            if (metodo == "POST")
            {
                if (h.TryGetValue("Content-Type", out v)) pedido.ContentType = v;
                pedido.ContentLength = corpo.Length;
                using (Stream e = pedido.GetRequestStream()) e.Write(corpo, 0, corpo.Length);
            }
            HttpWebResponse w = Obter(pedido);
            // 1a visita: o sorter redireciona para criar a sessao de visitante (guest). Com a sessao guardada, pede de novo.
            if (metodo == "GET" && w.ResponseUri != null && !string.Equals(w.ResponseUri.AbsolutePath, new Uri(sorterBase + noSorter).AbsolutePath, StringComparison.OrdinalIgnoreCase))
            {
                w.Close(); GuardarSessao();
                HttpWebRequest de2 = (HttpWebRequest)WebRequest.Create(sorterBase + noSorter);
                de2.Method = "GET"; de2.Timeout = 30000; de2.ReadWriteTimeout = 30000; de2.AllowAutoRedirect = true; de2.CookieContainer = Cookies;
                de2.Accept = pedido.Accept; de2.Headers["X-Requested-With"] = pedido.Headers["X-Requested-With"];
                de2.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
                w = Obter(de2);
            }
            using (w)
            using (Stream r = w.GetResponseStream())
            using (MemoryStream m = new MemoryStream())
            {
                r.CopyTo(m);
                GuardarSessao();
                byte[] dados = m.ToArray();
                Responder(s, (int)w.StatusCode, w.ContentType, dados, cors);
            }
        }
        catch (Exception e)
        {
            Json(s, 502, "{\"code\":502,\"msg\":\"A ponte nao alcancou o sorter (" + sorterBase + "): " + e.Message.Replace("\\", "/").Replace("\"", "'") + ". Confira se o Tailscale esta conectado.\"}", cors);
        }
    }
    // Segue, um passo por vez, o caminho ate /query/trace e mostra status, redirecionamentos, cookies e se achou o token.
    static string Diagnostico()
    {
        StringBuilder t = new StringBuilder();
        t.Append("Ponte ").Append(Versao).Append(" | sorter ").Append(sorterBase).Append(" | ").Append(DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")).Append("\r\n");
        t.Append("Cookies guardados: ");
        foreach (Cookie k in Cookies.GetCookies(new Uri(sorterBase + "/"))) t.Append(k.Name).Append(" (").Append(k.Value.Length).Append(" car.) ");
        t.Append("\r\n\r\n");
        string url = sorterBase + "/query/trace";
        for (int passo = 1; passo <= 8; passo++)
        {
            try
            {
                HttpWebRequest p = (HttpWebRequest)WebRequest.Create(url);
                p.AllowAutoRedirect = false; p.CookieContainer = Cookies; p.Timeout = 20000; p.Accept = "*/*"; p.Headers["X-Requested-With"] = "XMLHttpRequest";
                p.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
                using (HttpWebResponse w = Obter(p))
                {
                    t.Append(passo).Append(") GET ").Append(url).Append(" -> HTTP ").Append((int)w.StatusCode).Append(" ").Append(w.ContentType).Append("\r\n");
                    string sc = w.Headers["Set-Cookie"]; if (!string.IsNullOrEmpty(sc)) t.Append("   Set-Cookie: ").Append(Regex.Replace(sc, "=([^;,]{6})[^;,]*", "=$1...")).Append("\r\n");
                    string loc = w.Headers["Location"];
                    string corpo; using (StreamReader r = new StreamReader(w.GetResponseStream(), Encoding.UTF8)) corpo = r.ReadToEnd();
                    if (!string.IsNullOrEmpty(loc) && (int)w.StatusCode >= 300 && (int)w.StatusCode < 400)
                    {
                        t.Append("   Location: ").Append(loc).Append("\r\n");
                        url = new Uri(new Uri(url), loc).ToString(); continue;
                    }
                    bool token = Regex.IsMatch(corpo, "name=[\"']_token[\"']|name=[\"']csrf-token[\"']");
                    t.Append("   Token CSRF na pagina: ").Append(token ? "SIM" : "NAO").Append(" | tamanho ").Append(corpo.Length).Append("\r\n\r\n");
                    Match js = Regex.Match(corpo, "(location\\.(href|replace)[^;\\n]{0,160}|_token[^\\n]{0,120}|csrf[^\\n]{0,120})", RegexOptions.IgnoreCase);
                    if (js.Success) t.Append("Trecho: ").Append(js.Value).Append("\r\n\r\n");
                    t.Append("Inicio da pagina:\r\n").Append(corpo.Length > 2500 ? corpo.Substring(0, 2500) : corpo);
                    break;
                }
            }
            catch (Exception e) { t.Append(passo).Append(") erro: ").Append(e.Message).Append("\r\n"); break; }
        }
        GuardarSessao();
        return t.ToString();
    }
    static void Navegar(NetworkStream s, string metodo, string alvo, Dictionary<string, string> h, byte[] corpo)
    {
        if (metodo != "GET" && metodo != "POST" && metodo != "HEAD") { Responder(s, 405, "text/plain", Encoding.UTF8.GetBytes("metodo nao aceito"), null); return; }
        string v;
        try
        {
            HttpWebRequest p = (HttpWebRequest)WebRequest.Create(sorterBase + alvo);
            p.Method = metodo; p.Timeout = 30000; p.ReadWriteTimeout = 30000; p.AllowAutoRedirect = false; p.CookieContainer = Cookies;
            p.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
            p.Accept = h.TryGetValue("Accept", out v) ? v : "*/*";
            if (h.TryGetValue("User-Agent", out v)) p.UserAgent = v;
            if (h.TryGetValue("X-Requested-With", out v)) p.Headers["X-Requested-With"] = v;
            if (h.TryGetValue("Accept-Language", out v)) p.Headers["Accept-Language"] = v;
            if (h.TryGetValue("Referer", out v)) { try { Uri r = new Uri(v); p.Referer = sorterBase + r.PathAndQuery; } catch { } }
            if (metodo == "POST")
            {
                if (h.TryGetValue("Content-Type", out v)) p.ContentType = v;
                p.ContentLength = corpo.Length;
                using (Stream e = p.GetRequestStream()) e.Write(corpo, 0, corpo.Length);
            }
            using (HttpWebResponse w = Obter(p))
            using (Stream r = w.GetResponseStream())
            using (MemoryStream m = new MemoryStream())
            {
                if (r != null) r.CopyTo(m);
                GuardarSessao();
                Dictionary<string, string> extra = new Dictionary<string, string>();
                string loc = w.Headers["Location"];
                if (!string.IsNullOrEmpty(loc))
                {
                    if (loc.StartsWith(sorterBase, StringComparison.OrdinalIgnoreCase)) loc = loc.Substring(sorterBase.Length);
                    if (loc.Length == 0) loc = "/";
                    extra["Location"] = loc;
                }
                byte[] dados = m.ToArray();
                // links absolutos das telas do sorter (http://10.1.164.9/...) passam a apontar para a propria ponte
                string tipo = w.ContentType ?? "";
                if (Regex.IsMatch(tipo, "html|javascript|css|json", RegexOptions.IgnoreCase))
                {
                    string txt = Encoding.UTF8.GetString(dados);
                    string host = new Uri(sorterBase).Authority;
                    string novo = txt.Replace(sorterBase, "").Replace("//" + host, "//127.0.0.1:" + ((IPEndPoint)ouvinte.LocalEndpoint).Port);
                    if (novo != txt) dados = Encoding.UTF8.GetBytes(novo);
                }
                Responder(s, (int)w.StatusCode, w.ContentType, dados, extra);
            }
        }
        catch (Exception e)
        {
            Responder(s, 502, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("A ponte nao alcancou o sorter (" + sorterBase + "): " + e.Message + ". Confira se o Tailscale esta conectado."), null);
        }
    }
    // HttpWebRequest lanca excecao em 4xx/5xx: devolve a resposta mesmo assim
    static HttpWebResponse Obter(HttpWebRequest p)
    {
        try { return (HttpWebResponse)p.GetResponse(); }
        catch (WebException e) { if (e.Response != null) return (HttpWebResponse)e.Response; throw; }
    }
    static bool Iguais(string a, string b)
    {
        if (a.Length != b.Length) return false;
        int d = 0; for (int i = 0; i < a.Length; i++) d |= a[i] ^ b[i];
        return d == 0;
    }
    static void Json(NetworkStream s, int status, string json, Dictionary<string, string> cors)
    {
        Responder(s, status, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(json), cors);
    }
    static void Responder(NetworkStream s, int status, string tipo, byte[] corpo, Dictionary<string, string> extra)
    {
        StringBuilder t = new StringBuilder();
        t.Append("HTTP/1.1 ").Append(status).Append(status < 300 ? " OK" : " Erro").Append("\r\n");
        if (tipo != null) t.Append("Content-Type: ").Append(tipo).Append("\r\n");
        t.Append("Content-Length: ").Append(corpo == null ? 0 : corpo.Length).Append("\r\n");
        t.Append("Cache-Control: no-store\r\nConnection: close\r\n");
        if (extra != null) foreach (KeyValuePair<string, string> k in extra) t.Append(k.Key).Append(": ").Append(k.Value).Append("\r\n");
        t.Append("\r\n");
        byte[] cab = Encoding.ASCII.GetBytes(t.ToString());
        s.Write(cab, 0, cab.Length);
        if (corpo != null && corpo.Length > 0) s.Write(corpo, 0, corpo.Length);
        s.Flush();
    }
}
'@

try { Add-Type -TypeDefinition $codigo -Language CSharp } catch { exit 1 }
[PonteSite]::Iniciar(8790, '10.1.164.9')
if (-not [PonteSite]::Ativa) { exit 0 }   # porta em uso: outra copia (ou o app da casa) ja faz a ligacao
while ($true) { Start-Sleep -Seconds 3600 }
