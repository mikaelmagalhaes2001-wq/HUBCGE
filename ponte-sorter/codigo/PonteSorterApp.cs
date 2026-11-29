// PONTE DO SORTER - dois aplicativos feitos deste mesmo arquivo:
//   com /define:EMPRESA  -> máquina que fica na base, na rede do sorter
//   sem o define         -> máquinas de fora (casa)
// O aplicativo não abre portas para a rede e não guarda senhas. Ele mostra a situação e executa,
// quando a pessoa clica no botão principal e confirma, a instalação do Tailscale oficial (pelo winget do Windows) e os comandos dele.
// Casa (1.3): também atende o SITE do Hub CGE em http://127.0.0.1:8790 (só neste computador), repassando ao sorter
// pelo Tailscale. O navegador não deixa um site https chamar http://10.1.164.9; chamar o próprio computador ele deixa.
// Exige a chave mostrada no app; só consulta (/sortercmd é recusado).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

#if EMPRESA
[assembly: AssemblyTitle("Ponte do Sorter - Empresa")]
[assembly: AssemblyProduct("Ponte do Sorter - Empresa")]
#else
[assembly: AssemblyTitle("Ponte do Sorter - Casa")]
[assembly: AssemblyProduct("Ponte do Sorter - Casa")]
#endif
[assembly: AssemblyDescription("Acesso ao sorter por outra rede usando o Tailscale")]
[assembly: AssemblyCompany("J&T MG CGE")]
[assembly: AssemblyVersion("1.4.2.0")]
[assembly: AssemblyFileVersion("1.4.2.0")]

class Situacao
{
    public bool Instalado, Conectado, Sorter, Rota, Aprovada, SempreLigado;
    public string Conta = "";
}

class Janela : Form
{
#if EMPRESA
    const bool EhEmpresa = true;
    const string Nome = "Ponte do Sorter - Empresa";
    const string Pasta = "PonteSorterEmpresa";
#else
    const bool EhEmpresa = false;
    const string Nome = "Ponte do Sorter - Casa";
    const string Pasta = "PonteSorterCasa";
#endif
    const string Sorter = "10.1.164.9";
    const int PortaSite = 8790;

    static readonly Color Tinta = Color.FromArgb(23, 33, 46), Cinza = Color.FromArgb(102, 115, 133), Linha = Color.FromArgb(228, 232, 238),
        Verde = Color.FromArgb(31, 157, 85), Vermelho = Color.FromArgb(200, 16, 46), Ambar = Color.FromArgb(217, 138, 31);

    readonly List<Label[]> linhas = new List<Label[]>();
    TextBox registro;
    Button principal, desligar, abrir, aprovar, baixar, instalar, copiarChave;
    CheckBox autorizado;
    NotifyIcon bandeja;
    bool sair;
    bool ocupado, consultando;
    Situacao atual = new Situacao();

    static string Tailscale()
    {
        string p = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Tailscale\\tailscale.exe");
        string p64 = Environment.GetEnvironmentVariable("ProgramW6432");
        if (!File.Exists(p) && p64 != null) p = Path.Combine(p64, "Tailscale\\tailscale.exe");
        return File.Exists(p) ? p : null;
    }
    static bool Administrador() { return new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator); }

    // ---------------------------------------------------------------- tela
    public Janela()
    {
        Text = Nome;
        Font = new Font("Segoe UI", 9.5f);
        BackColor = Color.White; ForeColor = Tinta;
        AutoScaleDimensions = new SizeF(96f, 96f); AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(560, EhEmpresa ? 712 : 640);
        FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;

        int y = 18;
        Rotulo(Nome, 24, y, 512, 30, new Font("Segoe UI", 15f, FontStyle.Bold), Tinta); y += 34;
        Rotulo(EhEmpresa ? "Deixe aberto o computador que fica na base, ligado na rede do sorter."
                         : "Use o sorter de qualquer rede, pelo computador que fica na base.", 24, y, 512, 20, Font, Cinza); y += 36;

        NovaLinha("Tailscale instalado", ref y);
        NovaLinha("Conectado à sua conta", ref y);
        if (EhEmpresa) { NovaLinha("Sorter alcançado por este computador", ref y); NovaLinha("Compartilhando o endereço do sorter", ref y); NovaLinha("Rota aprovada no site do Tailscale", ref y); NovaLinha("Windows ajustado para nunca desligar", ref y); }
        else { NovaLinha("Usando o caminho até o sorter", ref y); NovaLinha("Sorter respondendo", ref y); NovaLinha("Ligação com o site (Hub CGE)", ref y); }
        y += 10;

        if (EhEmpresa)
        {
            autorizado = Caixa("A TI da empresa autorizou o acesso remoto ao sorter", y); y += 26;
            Rotulo("Com o app aberto o computador não suspende nem apaga a tela. Ao ligar a ponte isso fica gravado no Windows (também sem hibernar). Fechar a janela só esconde o app perto do relógio.", 24, y, 512, 54, new Font("Segoe UI", 8.75f), Cinza); y += 58;
        }

        principal = Botao(EhEmpresa ? "Instalar e ligar" : "Instalar e conectar", 24, y, 168, true);
        abrir = Botao("Abrir o sorter", 200, y, 160, false);
        desligar = Botao(EhEmpresa ? "Desligar a ponte" : "Desconectar", 368, y, 168, false); y += 44;
        baixar = Botao("Obter o Tailscale", 24, y, 168, false);
        aprovar = Botao("Site do Tailscale", 200, y, 160, false);
        instalar = Botao("Desinstalar o app", 368, y, 168, false); y += 44;
#if !EMPRESA
        copiarChave = Botao("Copiar chave do site", 24, y, 168, true);
        Rotulo("No site: módulo Token > Ponte do sorter. Endereço http://127.0.0.1:" + PortaSite + " e esta chave.", 200, y + 2, 336, 36, new Font("Segoe UI", 8.75f), Cinza);
        y += 44;
#endif
        y += 6;

        registro = new TextBox();
        registro.Multiline = true; registro.ReadOnly = true; registro.ScrollBars = ScrollBars.Vertical;
        registro.BorderStyle = BorderStyle.FixedSingle; registro.BackColor = Color.FromArgb(247, 248, 250); registro.ForeColor = Cinza;
        registro.SetBounds(24, y, 512, ClientSize.Height - y - 18);
        Controls.Add(registro);

        principal.Click += delegate { if (Confirmar() && InstalarApp()) EmSegundoPlano(Ligar); };
        desligar.Click += delegate { EmSegundoPlano(Desligar); };
        abrir.Click += delegate { Abrir("http://" + Sorter + "/home"); };
        baixar.Click += delegate { Abrir("https://tailscale.com/download/windows"); };
        aprovar.Click += delegate { Abrir("https://login.tailscale.com/admin/machines"); };
        instalar.Click += delegate { Desinstalar(); };
#if !EMPRESA
        copiarChave.Click += delegate
        {
            try { Clipboard.SetText(PonteSite.Chave()); Escrever("Chave copiada. Cole no site: módulo Token > Ponte do sorter (endereço http://127.0.0.1:" + PortaSite + ")."); }
            catch (Exception e) { Escrever("Não consegui copiar: " + e.Message + ". A chave é: " + PonteSite.Chave()); }
        };
        PonteSite.Registro = Escrever;
        PonteSite.Iniciar(PortaSite, Sorter);
#endif

        System.Windows.Forms.Timer relogio = new System.Windows.Forms.Timer();
        relogio.Interval = 15000; relogio.Tick += delegate { ManterAcordado(); Atualizar(); }; relogio.Start();
        ManterAcordado();
        CriarBandeja();
        Shown += delegate { Escrever("Verificando…"); Atualizar(); };
        Pintar();
    }

    Label Rotulo(string t, int x, int y, int w, int h, Font f, Color c)
    {
        Label l = new Label(); l.Text = t; l.Font = f; l.ForeColor = c; l.UseMnemonic = false; l.SetBounds(x, y, w, h); Controls.Add(l); return l;
    }
    void NovaLinha(string texto, ref int y)
    {
        Panel risco = new Panel(); risco.BackColor = Linha; risco.SetBounds(24, y, 512, 1); Controls.Add(risco);
        Label ponto = Rotulo("●", 24, y + 8, 22, 22, new Font("Segoe UI", 11f), Cinza);
        Label nome = Rotulo(texto, 50, y + 9, 330, 22, Font, Tinta);
        Label estado = Rotulo("…", 380, y + 9, 156, 22, new Font("Segoe UI", 9.5f, FontStyle.Bold), Cinza);
        estado.TextAlign = ContentAlignment.TopRight;
        linhas.Add(new Label[] { ponto, nome, estado }); y += 36;
    }
    CheckBox Caixa(string t, int y) { CheckBox c = new CheckBox(); c.Text = t; c.SetBounds(26, y, 510, 22); Controls.Add(c); c.CheckedChanged += delegate { Pintar(); }; return c; }
    Button Botao(string t, int x, int y, int w, bool forte)
    {
        Button b = new Button(); b.Text = t; b.SetBounds(x, y, w, 36); b.FlatStyle = FlatStyle.Flat; b.Cursor = Cursors.Hand;
        b.FlatAppearance.BorderColor = forte ? Vermelho : Color.FromArgb(216, 222, 230);
        b.BackColor = forte ? Vermelho : Color.White; b.ForeColor = forte ? Color.White : Tinta;
        if (forte) b.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
        Controls.Add(b); return b;
    }
    void Marcar(int i, bool ok, string sim, string nao)
    {
        linhas[i][0].ForeColor = ok ? Verde : Ambar; linhas[i][2].ForeColor = ok ? Verde : Ambar; linhas[i][2].Text = ok ? sim : nao;
    }
    void Pintar()
    {
        Situacao s = atual;
        Marcar(0, s.Instalado, "sim", "falta instalar");
        Marcar(1, s.Conectado, s.Conta.Length > 0 ? s.Conta : "sim", "não");
        if (EhEmpresa) { Marcar(2, s.Sorter, "respondendo", "sem resposta"); Marcar(3, s.Rota, "ligado", "desligado"); Marcar(4, s.Aprovada, "aprovada", "pendente"); Marcar(5, s.SempreLigado, "gravado", "ainda não"); }
        else { Marcar(2, s.Rota, "ligado", "desligado"); Marcar(3, s.Sorter, "respondendo", "sem resposta"); Marcar(4, PonteSite.Ativa, "porta " + PortaSite, PonteSite.Falha.Length > 0 ? "falhou" : "iniciando"); }
        principal.Enabled = !ocupado && (!EhEmpresa || (autorizado.Checked && s.Sorter));
        instalar.Enabled = !ocupado && Instalado();
        principal.BackColor = principal.Enabled ? Vermelho : Color.FromArgb(232, 158, 170);
        desligar.Enabled = !ocupado && s.Instalado && s.Rota;
        abrir.Enabled = s.Sorter;
        baixar.Enabled = !s.Instalado;
    }
    void Escrever(string t)
    {
        if (IsDisposed) return;
        if (InvokeRequired) { try { BeginInvoke(new Action<string>(Escrever), t); } catch { } return; }
        registro.AppendText(DateTime.Now.ToString("HH:mm:ss") + "  " + t + Environment.NewLine);
    }
    void Abrir(string endereco) { try { Process.Start(new ProcessStartInfo(endereco) { UseShellExecute = true }); } catch (Exception e) { Escrever("Não consegui abrir " + endereco + ": " + e.Message); } }

    // ---------------------------------------------------------------- situação (só leitura)
    static int Executar(string argumentos, int limiteMs, Action<string> cadaLinha, StringBuilder saida)
    {
        ProcessStartInfo i = new ProcessStartInfo(Tailscale(), argumentos);
        i.UseShellExecute = false; i.CreateNoWindow = true; i.RedirectStandardOutput = true; i.RedirectStandardError = true;
        i.StandardOutputEncoding = Encoding.UTF8; i.StandardErrorEncoding = Encoding.UTF8;
        using (Process p = new Process())
        {
            p.StartInfo = i;
            DataReceivedEventHandler recebe = delegate(object o, DataReceivedEventArgs e)
            {
                if (e.Data == null) return;
                if (saida != null) lock (saida) saida.AppendLine(e.Data);
                if (cadaLinha != null) cadaLinha(e.Data);
            };
            p.OutputDataReceived += recebe; p.ErrorDataReceived += recebe;
            p.Start(); p.BeginOutputReadLine(); p.BeginErrorReadLine();
            if (!p.WaitForExit(limiteMs)) { try { p.Kill(); } catch { } return -1; }
            p.WaitForExit();
            return p.ExitCode;
        }
    }
    static bool SorterResponde()
    {
        try { using (TcpClient t = new TcpClient()) return t.ConnectAsync(Sorter, 80).Wait(4000) && t.Connected; }
        catch { return false; }
    }
    static Situacao Ler()
    {
        Situacao s = new Situacao();
        s.Instalado = Tailscale() != null;
        s.Sorter = SorterResponde();
        if (EhEmpresa) s.SempreLigado = EnergiaGravada();
        if (!s.Instalado) return s;
        StringBuilder estado = new StringBuilder(), prefs = new StringBuilder();
        Executar("status --json", 8000, null, estado);
        Executar("debug prefs", 8000, null, prefs);
        string e = estado.ToString(), p = prefs.ToString();
        s.Conectado = Regex.IsMatch(e, "\"BackendState\"\\s*:\\s*\"Running\"");
        if (EhEmpresa)
        {
            Match m = Regex.Match(p, "\"AdvertiseRoutes\"\\s*:\\s*\\[([^\\]]*)\\]");
            s.Rota = m.Success && m.Groups[1].Value.Contains(Sorter + "/32");
            Match eu = Regex.Match(e, "\"Self\"\\s*:\\s*\\{.*?(\"Peer\"|$)", RegexOptions.Singleline);
            s.Aprovada = s.Rota && eu.Success && Regex.IsMatch(eu.Value, "\"PrimaryRoutes\"\\s*:\\s*\\[[^\\]]*" + Regex.Escape(Sorter) + "/32");
        }
        else s.Rota = Regex.IsMatch(p, "\"RouteAll\"\\s*:\\s*true");
        return s;
    }
    void Atualizar()
    {
        if (consultando || ocupado) return;
        consultando = true;
        ThreadPool.QueueUserWorkItem(delegate
        {
            Situacao s = null;
            try { s = Ler(); } catch (Exception e) { Escrever("Falha ao verificar: " + e.Message); }
            try
            {
                BeginInvoke(new Action(delegate
                {
                    consultando = false;
                    if (s == null) return;
                    bool primeira = registro.Lines.Length <= 2;
                    atual = s; Pintar();
                    if (primeira) Escrever(Conselho(s));
                }));
            }
            catch { consultando = false; }
        });
    }
    static string Conselho(Situacao s)
    {
        if (EhEmpresa)
        {
            if (!s.Sorter) return "Este computador não alcança o sorter. Ligue-o na rede do sorter.";
            if (!s.Instalado || !s.Conectado || !s.Rota) return "Marque a autorização da TI e clique em \"Instalar e ligar\". O app faz o resto.";
            if (!s.Aprovada) return "Falta aprovar a rota no site: máquina > Edit route settings > " + Sorter + "/32.";
            if (!s.SempreLigado) return "Ponte no ar, mas o Windows ainda pode desligar. Clique em \"Instalar e ligar\" para gravar os ajustes de energia.";
            return "Ponte no ar. Deixe este computador ligado e na tomada.";
        }
        if (!s.Instalado || !s.Conectado || !s.Rota) return "Clique em \"Instalar e conectar\". Na primeira vez, entre com a mesma conta da máquina da empresa.";
        if (!s.Sorter) return "Sem resposta do sorter. Confira se a máquina da empresa está ligada e com a rota aprovada.";
        return "Pronto: o navegador e o Hub CGE já alcançam o sorter.";
    }

    // ---------------------------------------------------------------- ações (só quando a pessoa clica)
    void EmSegundoPlano(Action acao)
    {
        if (ocupado) return;
        ocupado = true; Pintar();
        ThreadPool.QueueUserWorkItem(delegate
        {
            try { acao(); } catch (Exception e) { Escrever("Não deu certo: " + e.Message); }
            try { BeginInvoke(new Action(delegate { ocupado = false; Pintar(); Atualizar(); })); } catch { }
        });
    }
    bool Rodar(string argumentos, int limiteMs)
    {
        Escrever("tailscale " + argumentos);
        bool abriu = false;
        int codigo = Executar(argumentos, limiteMs, delegate(string linha)
        {
            if (linha.Trim().Length == 0) return;
            Escrever("   " + linha.Trim());
            Match m = Regex.Match(linha, "https://login\\.tailscale\\.com/\\S+");
            if (m.Success && !abriu) { abriu = true; Abrir(m.Value); }
        }, null);
        if (codigo == -1) Escrever("O Tailscale demorou demais. Termine o login no navegador e clique de novo.");
        else if (codigo != 0) Escrever("O Tailscale devolveu erro (código " + codigo + ").");
        return codigo == 0;
    }
    // Uma confirmação só, dizendo tudo o que o botão vai fazer neste computador.
    bool Confirmar()
    {
        string t = "O app vai fazer sozinho, neste computador:\n\n• instalar este app e criar os atalhos;\n";
        if (Tailscale() == null) t += "• instalar o Tailscale oficial pelo winget do Windows, aceitando os termos dele (tailscale.com/terms);\n";
        t += "• abrir o login do Tailscale no navegador (só na primeira vez);\n";
        t += EhEmpresa ? "• abrir sozinho quando você entrar no Windows;\n• gravar no Windows: nunca suspender, hibernar nem apagar a tela;\n• compartilhar só o endereço do sorter (" + Sorter + ") com os aparelhos da sua conta.\n" : "• usar o caminho até o sorter;\n• abrir sozinho (perto do relógio) quando você entrar no Windows, para o site do Hub CGE alcançar o sorter.\n";
        return MessageBox.Show(this, t + "\nContinuar?", Nome, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) == DialogResult.OK;
    }
    bool InstalarTailscale()
    {
        if (Tailscale() != null) return true;
        Escrever("Instalando o Tailscale (pode levar alguns minutos; aceite o aviso do Windows)…");
        try
        {
            ProcessStartInfo i = new ProcessStartInfo("winget.exe", "install --exact --id Tailscale.Tailscale --source winget --silent --accept-package-agreements --accept-source-agreements --disable-interactivity");
            i.UseShellExecute = false; i.CreateNoWindow = true;
            using (Process p = Process.Start(i)) { if (!p.WaitForExit(600000)) Escrever("A instalação passou de 10 minutos."); else if (p.ExitCode != 0) Escrever("O winget devolveu o código " + p.ExitCode + "."); }
        }
        catch (Exception e) { Escrever("Não consegui usar o winget: " + e.Message); }
        if (Tailscale() == null)
        {
            Escrever("Instale o Tailscale pela página que vai abrir e clique no botão vermelho de novo.");
            Abrir("https://tailscale.com/download/windows"); return false;
        }
        Escrever("Tailscale instalado. Aguardando o serviço dele iniciar…");
        for (int n = 0; n < 30; n++) { StringBuilder t = new StringBuilder(); Executar("status --json", 5000, null, t); if (t.ToString().Contains("BackendState")) break; Thread.Sleep(2000); }
        return true;
    }
    void Ligar()
    {
        if (EhEmpresa) GravarEnergia();
        if (!InstalarTailscale()) return;
        atual = Ler();
        if (!atual.Conectado && !Rodar(EhEmpresa ? "up --unattended" : "up", 300000)) return;
        if (EhEmpresa)
        {
            if (!SorterResponde()) { Escrever("O sorter não respondeu. Nada foi compartilhado."); return; }
            if (!Rodar("set --advertise-routes=" + Sorter + "/32", 60000)) return;
            Thread.Sleep(3000);
            if (Ler().Aprovada) Escrever("Pronto: ponte no ar.");
            else
            {
                Escrever("Último passo, só na primeira vez, no site que abriu: menu \"...\" deste computador > Edit route settings > marque " + Sorter + "/32 > Save. No mesmo menu: Disable key expiry.");
                Abrir("https://login.tailscale.com/admin/machines");
            }
        }
        else
        {
            if (!Rodar("set --accept-routes=true", 60000)) return;
            Escrever(SorterResponde() ? "Pronto: o sorter respondeu." : "Conectado, mas o sorter ainda não respondeu. Confira a máquina da empresa.");
        }
    }
    void Desligar()
    {
        if (Rodar(EhEmpresa ? "set --advertise-routes=" : "set --accept-routes=false", 60000))
            Escrever(EhEmpresa ? "Este computador não compartilha mais o sorter." : "Este computador não usa mais o caminho até o sorter.");
    }
    // ---------------------------------------------------------------- computador sempre ligado (só no app da empresa)
    [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint estado);
    const uint CONTINUO = 0x80000000, SISTEMA_ACORDADO = 0x00000001, TELA_ACESA = 0x00000002;
    // Vale enquanto o app está aberto (sempre chamado pela thread da janela). Não muda nenhuma configuração.
    static void ManterAcordado() { if (EhEmpresa) SetThreadExecutionState(CONTINUO | SISTEMA_ACORDADO | TELA_ACESA); }
    static int PowerCfg(string argumentos, StringBuilder saida)
    {
        ProcessStartInfo i = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "powercfg.exe"), argumentos);
        i.UseShellExecute = false; i.CreateNoWindow = true; i.RedirectStandardOutput = true;
        using (Process p = Process.Start(i))
        {
            string t = p.StandardOutput.ReadToEnd();
            if (saida != null) saida.Append(t);
            if (!p.WaitForExit(15000)) return -1;
            return p.ExitCode;
        }
    }
    // Os dois últimos números 0x... da consulta são o valor na tomada e o valor na bateria, em qualquer idioma do Windows.
    static bool Zerado(string grupo, string ajuste)
    {
        StringBuilder t = new StringBuilder();
        if (PowerCfg("/query SCHEME_CURRENT " + grupo + " " + ajuste, t) != 0) return false;
        MatchCollection m = Regex.Matches(t.ToString(), "0x[0-9a-fA-F]{8}");
        return m.Count >= 2 && m[m.Count - 1].Value == "0x00000000" && m[m.Count - 2].Value == "0x00000000";
    }
    static bool EnergiaGravada()
    {
        try { return Zerado("SUB_SLEEP", "STANDBYIDLE") && Zerado("SUB_VIDEO", "VIDEOIDLE"); }
        catch { return false; }
    }
    // Grava no Windows (quando a pessoa clica em "Ligar a ponte"): vale com o app fechado e antes de alguém entrar.
    void GravarEnergia()
    {
        Escrever("Gravando no Windows: nunca suspender, hibernar nem apagar a tela…");
        List<string> falhas = new List<string>();
        foreach (string item in new string[] { "monitor-timeout", "standby-timeout", "hibernate-timeout", "disk-timeout" })
            foreach (string fonte in new string[] { "-ac", "-dc" })
                if (PowerCfg("/change " + item + fonte + " 0", null) != 0) falhas.Add(item + fonte);
        foreach (string valor in new string[] { "/setacvalueindex", "/setdcvalueindex" })
        {
            PowerCfg(valor + " SCHEME_CURRENT SUB_BUTTONS LIDACTION 0", null);   // fechar a tampa não faz nada (só existe em notebook)
            PowerCfg(valor + " SCHEME_CURRENT SUB_SLEEP HYBRIDSLEEP 0", null);
        }
        PowerCfg("/setactive SCHEME_CURRENT", null);
        if (PowerCfg("/hibernate off", null) != 0) falhas.Add("desligar a hibernação (abra como administrador)");
        if (falhas.Count > 0) Escrever("Não consegui gravar: " + string.Join(", ", falhas.ToArray()));
        Escrever(EnergiaGravada() ? "Conferido: suspensão e tela em \"nunca\"." : "Atenção: o Windows não confirmou o ajuste. Confira em Configurações > Energia (pode haver regra da TI).");
    }
    // Fechar a janela só esconde o app: ele continua segurando o computador acordado. Para encerrar: ícone perto do relógio > Sair.
    void CriarBandeja()
    {
        bandeja = new NotifyIcon();
        bandeja.Icon = SystemIcons.Application; bandeja.Text = EhEmpresa ? "Ponte do Sorter - computador sempre ligado" : "Ponte do Sorter - ligação com o site";
        ContextMenuStrip menu = new ContextMenuStrip();
        menu.Items.Add("Abrir", null, delegate { Mostrar(); });
        menu.Items.Add(EhEmpresa ? "Sair (o app deixa de segurar o computador)" : "Sair (o site deixa de alcançar o sorter)", null, delegate { sair = true; Close(); });
        bandeja.ContextMenuStrip = menu; bandeja.DoubleClick += delegate { Mostrar(); };
        bandeja.Visible = true;
        FormClosing += delegate(object o, FormClosingEventArgs e)
        {
            if (sair || e.CloseReason != CloseReason.UserClosing) return;
            e.Cancel = true; Hide();
            bandeja.ShowBalloonTip(4000, Nome, EhEmpresa ? "Continuo aberto aqui, mantendo o computador ligado." : "Continuo aberto aqui: o site do Hub CGE segue alcançando o sorter.", ToolTipIcon.Info);
        };
        FormClosed += delegate { bandeja.Visible = false; bandeja.Dispose(); };
    }
    void Mostrar() { Show(); WindowState = FormWindowState.Normal; ShowInTaskbar = true; Activate(); }

    // ---------------------------------------------------------------- instalação do próprio app (só para o usuário atual)
    static string Destino() { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs\\" + Pasta); }
    static string ExeInstalado() { return Path.Combine(Destino(), Pasta + ".exe"); }
    static bool Instalado() { return File.Exists(ExeInstalado()); }
    const string ChaveInicio = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    static string[] Atalhos()
    {
        return new string[] {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Nome + ".lnk"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), Nome + ".lnk") };
    }
    const string ChaveDesinstalar = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\";
    bool InstalarApp()
    {
        try
        {
            Directory.CreateDirectory(Destino());
            if (!string.Equals(Application.ExecutablePath, ExeInstalado(), StringComparison.OrdinalIgnoreCase)) File.Copy(Application.ExecutablePath, ExeInstalado(), true);
            Type tipo = Type.GetTypeFromProgID("WScript.Shell");
            object shell = Activator.CreateInstance(tipo);
            foreach (string caminho in Atalhos())
            {
                object a = tipo.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { caminho });
                a.GetType().InvokeMember("TargetPath", BindingFlags.SetProperty, null, a, new object[] { ExeInstalado() });
                a.GetType().InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, a, new object[] { Destino() });
                a.GetType().InvokeMember("Save", BindingFlags.InvokeMethod, null, a, null);
            }
            using (RegistryKey k = Registry.CurrentUser.CreateSubKey(ChaveDesinstalar + Pasta))
            {
                k.SetValue("DisplayName", Nome); k.SetValue("DisplayVersion", "1.4.2"); k.SetValue("Publisher", "J&T MG CGE");
                k.SetValue("InstallLocation", Destino()); k.SetValue("DisplayIcon", ExeInstalado());
                k.SetValue("UninstallString", "\"" + ExeInstalado() + "\" --desinstalar");
                k.SetValue("NoModify", 1, RegistryValueKind.DWord); k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            }
            using (RegistryKey r = Registry.CurrentUser.CreateSubKey(ChaveInicio)) r.SetValue(Pasta, "\"" + ExeInstalado() + "\" --auto");   // Casa: a ligação com o site já fica pronta ao entrar no Windows
            Escrever("App instalado, com atalho na área de trabalho.");
            return true;
        }
        catch (Exception e) { Escrever("Não consegui instalar: " + e.Message); return false; }
    }
    void Desinstalar()
    {
        if (MessageBox.Show(this, "Remover o app deste usuário?\n\nA ponte e o Tailscale continuam como estão. Para parar de usar a ponte, clique antes em \"" + desligar.Text + "\".", Nome, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK) return;
        try
        {
            foreach (string caminho in Atalhos()) if (File.Exists(caminho)) File.Delete(caminho);
            Registry.CurrentUser.DeleteSubKeyTree(ChaveDesinstalar + Pasta, false);
            using (RegistryKey r = Registry.CurrentUser.OpenSubKey(ChaveInicio, true)) if (r != null) r.DeleteValue(Pasta, false);
            bool rodandoDeLa = string.Equals(Application.ExecutablePath, ExeInstalado(), StringComparison.OrdinalIgnoreCase);
            if (!rodandoDeLa && Instalado()) { File.Delete(ExeInstalado()); Directory.Delete(Destino()); }
            Pintar();
            Escrever(rodandoDeLa ? "Atalhos e registro removidos. Feche o app e apague a pasta " + Destino() : "App removido.");
        }
        catch (Exception e) { Escrever("Não consegui desinstalar: " + e.Message); }
    }

    // ---------------------------------------------------------------- entrada
    // Qualquer erro inesperado aparece numa mensagem e fica gravado em %LOCALAPPDATA%\<Pasta>\erro.txt (em vez de o app sumir calado).
    static void Falhou(object erro)
    {
        string texto = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + Convert.ToString(erro) + Environment.NewLine;
        string arq = "";
        try { string d = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Pasta); Directory.CreateDirectory(d); arq = Path.Combine(d, "erro.txt"); File.AppendAllText(arq, texto); } catch { }
        try { MessageBox.Show("O app encontrou um erro e precisa fechar.\n\n" + Convert.ToString(erro) + (arq.Length > 0 ? "\n\nDetalhes gravados em:\n" + arq : ""), Nome, MessageBoxButtons.OK, MessageBoxIcon.Error); } catch { }
    }
    [STAThread]
    static void Main(string[] args)
    {
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += delegate(object o, ThreadExceptionEventArgs e) { Falhou(e.Exception); };
        AppDomain.CurrentDomain.UnhandledException += delegate(object o, UnhandledExceptionEventArgs e) { Falhou(e.ExceptionObject); };
        try { Iniciar(args); }
        catch (Exception e) { Falhou(e); }
    }
    static void Iniciar(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        if (args.Length == 2 && args[0] == "--foto")   // desenha a janela num PNG, para conferência do layout
        {
            using (Janela j = new Janela())
            {
                j.StartPosition = FormStartPosition.Manual; j.Location = new Point(-3000, -3000); j.Show(); Application.DoEvents();
                j.atual = Ler(); j.Pintar(); j.Escrever(Conselho(j.atual)); Application.DoEvents();
                using (Bitmap b = new Bitmap(j.Width, j.Height)) { j.DrawToBitmap(b, new Rectangle(0, 0, j.Width, j.Height)); b.Save(args[1], ImageFormat.Png); }
            }
            return;
        }
        bool automatico = args.Length > 0 && args[0] == "--auto";   // aberto pelo Windows no login: sem perguntas, escondido
#if EMPRESA
        if (!automatico && !Administrador())
        {
            if (MessageBox.Show("Este app precisa ser aberto como administrador para ligar a ponte.\n\nAbrir como administrador agora?", Nome, MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
            {
                try { Process.Start(new ProcessStartInfo(Application.ExecutablePath, args.Length > 0 ? args[0] : "") { UseShellExecute = true, Verb = "runas" }); return; }
                catch { }
            }
        }
#endif
        // uma cópia só: o app pode já estar escondido perto do relógio (aberto no login)
        bool primeiraCopia = true; Mutex unico = null;
        try { unico = new Mutex(true, "Local\\" + Pasta, out primeiraCopia); } catch (UnauthorizedAccessException) { primeiraCopia = false; }
        if (!primeiraCopia && !(args.Length > 0 && args[0] == "--desinstalar"))
        {
            if (!automatico) MessageBox.Show("O app já está aberto, no ícone perto do relógio. Dê dois cliques nele." + (EhEmpresa ? "\n\nPara abrir como administrador, antes use \"Sair\" nesse ícone." : ""), Nome, MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        Janela janela = new Janela();
        if (automatico) { janela.WindowState = FormWindowState.Minimized; janela.ShowInTaskbar = false; janela.Shown += delegate { janela.Hide(); }; }
        if (args.Length > 0 && args[0] == "--desinstalar") janela.Shown += delegate { janela.Desinstalar(); };
        Application.Run(janela);
        GC.KeepAlive(unico);
    }
}

// ---------------------------------------------------------------- ligação com o SITE do Hub CGE (só no app da casa)
// Servidor HTTP mínimo em 127.0.0.1 (TcpListener: não pede administrador nem abre porta para a rede).
// O site chama http://127.0.0.1:8790/__s/<caminho do sorter> com o cabeçalho x-hub-chave; aqui o pedido vai ao sorter
// (http://10.1.164.9, alcançado pelo Tailscale) guardando o cookie da sessão, e a resposta volta com CORS para o site.
static class PonteSite
{
    public const string Versao = "1.4.2";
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
    // ---- sessão do sorter guardada em arquivo (o login feito pela ponte vale também depois de reiniciar o computador)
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
    static void Log(string t) { Action<string> r = Registro; if (r != null) r(t); }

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
            Log("Ligação com o site ativa em http://127.0.0.1:" + porta + ".");
        }
        catch (Exception e)
        {
            Ativa = false; Falha = e.Message; ouvinte = null;
            Log("Não consegui abrir a ligação com o site na porta " + porta + ": " + e.Message + " (outro programa usando a porta?)");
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

    // ---- HTTP: lê um pedido (cabeçalhos + corpo por Content-Length) e responde fechando a conexão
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
        // Telas do próprio sorter (para entrar com usuário e senha): http://127.0.0.1:<porta>/ no navegador deste computador.
        // Sem chave, mas só quando a pessoa digitou o endereço ou navegou dentro dele (Sec-Fetch-Site none/same-origin).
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
            if (h.TryGetValue("X-Requested-With", out v)) pedido.Headers["X-Requested-With"] = v;   // so se o site mandou: sem ele o sorter devolve a pagina HTML (com o token CSRF)
            pedido.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
            if (metodo == "POST")
            {
                if (h.TryGetValue("Content-Type", out v)) pedido.ContentType = v;
                pedido.ContentLength = corpo.Length;
                using (Stream e = pedido.GetRequestStream()) e.Write(corpo, 0, corpo.Length);
            }
            HttpWebResponse w = Obter(pedido);
            // 1ª visita: o sorter redireciona para criar a sessão de visitante (guest). Com a sessão guardada, pede de novo.
            if (metodo == "GET" && w.ResponseUri != null && !string.Equals(w.ResponseUri.AbsolutePath, new Uri(sorterBase + noSorter).AbsolutePath, StringComparison.OrdinalIgnoreCase))
            {
                w.Close(); GuardarSessao();
                HttpWebRequest de2 = (HttpWebRequest)WebRequest.Create(sorterBase + noSorter);
                de2.Method = "GET"; de2.Timeout = 30000; de2.ReadWriteTimeout = 30000; de2.AllowAutoRedirect = true; de2.CookieContainer = Cookies;
                de2.Accept = pedido.Accept; if (pedido.Headers["X-Requested-With"] != null) de2.Headers["X-Requested-With"] = pedido.Headers["X-Requested-With"];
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
    // Segue, um passo por vez, o caminho até /query/trace e mostra status, redirecionamentos, cookies e se achou o token.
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
                p.AllowAutoRedirect = false; p.CookieContainer = Cookies; p.Timeout = 20000; p.Accept = "*/*";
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
                // links absolutos das telas do sorter (http://10.1.164.9/...) passam a apontar para a própria ponte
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
    // HttpWebRequest lança exceção em 4xx/5xx: devolve a resposta mesmo assim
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
