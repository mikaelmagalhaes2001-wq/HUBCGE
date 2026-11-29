<# : bloco do cmd (o PowerShell le este mesmo arquivo a partir do fim deste bloco)
@echo off
title Ponte do Sorter - ligacao com o site (Hub CGE)
rem Liga o SITE do Hub CGE ao sorter (10.1.164.9) por este computador, usando o Tailscale que ja esta ligado
rem (app Ponte do Sorter - Casa conectado). Deixe esta janela aberta enquanto usa o Sorter no site.
rem Nao precisa de administrador nem instala nada: o PowerShell do Windows compila e roda o codigo abaixo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$f='%~f0'; iex ([IO.File]::ReadAllText($f))"
echo.
echo A ligacao parou. Feche esta janela ou aperte uma tecla para sair.
pause >nul
exit /b
#>
$ErrorActionPreference = 'Stop'
$Host.UI.RawUI.WindowTitle = 'Ponte do Sorter - ligacao com o site (Hub CGE)'
$codigo = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

public static class PonteSite
{
    public const string Versao = "1.3.0";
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
    static void Log(string t) { Action<string> r = Registro; if (r != null) r(t); else Console.WriteLine(DateTime.Now.ToString("HH:mm:ss") + "  " + t); }

    public static void Iniciar(int porta, string sorter)
    {
        if (ouvinte != null) return;
        sorterBase = "http://" + sorter;
        Chave();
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
        string dada; h.TryGetValue("x-hub-chave", out dada);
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
            pedido.Method = metodo; pedido.Timeout = 30000; pedido.ReadWriteTimeout = 30000; pedido.AllowAutoRedirect = false;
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
            using (HttpWebResponse w = Obter(pedido))
            using (Stream r = w.GetResponseStream())
            using (MemoryStream m = new MemoryStream())
            {
                r.CopyTo(m);
                Responder(s, (int)w.StatusCode, w.ContentType, m.ToArray(), cors);
            }
        }
        catch (Exception e)
        {
            Json(s, 502, "{\"code\":502,\"msg\":\"A ponte nao alcancou o sorter (" + sorterBase + "): " + e.Message.Replace("\\", "/").Replace("\"", "'") + ". Confira se o Tailscale esta conectado.\"}", cors);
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
try { Add-Type -TypeDefinition $codigo -Language CSharp } catch { Write-Host "Nao consegui preparar a ligacao: $($_.Exception.Message)" -ForegroundColor Red; return }
Write-Host ''
Write-Host '  PONTE DO SORTER - LIGACAO COM O SITE (Hub CGE)' -ForegroundColor Cyan
Write-Host '  -----------------------------------------------'
[PonteSite]::Iniciar(8790, '10.1.164.9')
if (-not [PonteSite]::Ativa) { Write-Host "  A porta 8790 esta em uso. Se o app Ponte do Sorter - Casa 1.3 estiver aberto, ele ja faz a ligacao: feche esta janela." -ForegroundColor Yellow; return }
$chave = [PonteSite]::Chave()
$copiou = $false; try { Set-Clipboard -Value $chave; $copiou = $true } catch { }
Write-Host ''
Write-Host '  No site: modulo Token > Ponte do sorter'
Write-Host '    Endereco: http://127.0.0.1:8790'
Write-Host "    Chave:    $chave" -ForegroundColor Green
if ($copiou) { Write-Host '    (a chave ja foi copiada: e so colar no site)' }
Write-Host ''
try { $t = New-Object Net.Sockets.TcpClient; $ok = $t.ConnectAsync('10.1.164.9', 80).Wait(4000) -and $t.Connected; $t.Close() } catch { $ok = $false }
if ($ok) { Write-Host '  Sorter respondendo pelo Tailscale.' -ForegroundColor Green } else { Write-Host '  Atencao: o sorter (10.1.164.9) nao respondeu. Confira se o Tailscale esta conectado (app Ponte do Sorter - Casa).' -ForegroundColor Yellow }
Write-Host ''
Write-Host '  Deixe esta janela aberta (pode minimizar). Para encerrar, feche a janela.'
while ($true) { Start-Sleep -Seconds 3600 }
