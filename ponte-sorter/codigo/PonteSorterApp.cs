// PONTE DO SORTER - dois aplicativos feitos deste mesmo arquivo:
//   com /define:EMPRESA  -> máquina que fica na base, na rede do sorter
//   sem o define         -> máquinas de fora (casa)
// O aplicativo NÃO repassa tráfego, não abre portas e não guarda senhas. Ele só mostra a situação e executa,
// quando a pessoa clica no botão principal e confirma, a instalação do Tailscale oficial (pelo winget do Windows) e os comandos dele.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Net.Sockets;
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
[assembly: AssemblyVersion("1.2.0.0")]
[assembly: AssemblyFileVersion("1.2.0.0")]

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

    static readonly Color Tinta = Color.FromArgb(23, 33, 46), Cinza = Color.FromArgb(102, 115, 133), Linha = Color.FromArgb(228, 232, 238),
        Verde = Color.FromArgb(31, 157, 85), Vermelho = Color.FromArgb(200, 16, 46), Ambar = Color.FromArgb(217, 138, 31);

    readonly List<Label[]> linhas = new List<Label[]>();
    TextBox registro;
    Button principal, desligar, abrir, aprovar, baixar, instalar;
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
        ClientSize = new Size(560, EhEmpresa ? 712 : 540);
        FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;

        int y = 18;
        Rotulo(Nome, 24, y, 512, 30, new Font("Segoe UI", 15f, FontStyle.Bold), Tinta); y += 34;
        Rotulo(EhEmpresa ? "Deixe aberto o computador que fica na base, ligado na rede do sorter."
                         : "Use o sorter de qualquer rede, pelo computador que fica na base.", 24, y, 512, 20, Font, Cinza); y += 36;

        NovaLinha("Tailscale instalado", ref y);
        NovaLinha("Conectado à sua conta", ref y);
        if (EhEmpresa) { NovaLinha("Sorter alcançado por este computador", ref y); NovaLinha("Compartilhando o endereço do sorter", ref y); NovaLinha("Rota aprovada no site do Tailscale", ref y); NovaLinha("Windows ajustado para nunca desligar", ref y); }
        else { NovaLinha("Usando o caminho até o sorter", ref y); NovaLinha("Sorter respondendo", ref y); }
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
        instalar = Botao("Desinstalar o app", 368, y, 168, false); y += 50;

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

        System.Windows.Forms.Timer relogio = new System.Windows.Forms.Timer();
        relogio.Interval = 15000; relogio.Tick += delegate { ManterAcordado(); Atualizar(); }; relogio.Start();
#if EMPRESA
        ManterAcordado();
        CriarBandeja();
#endif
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
        else { Marcar(2, s.Rota, "ligado", "desligado"); Marcar(3, s.Sorter, "respondendo", "sem resposta"); }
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
        t += EhEmpresa ? "• abrir sozinho quando você entrar no Windows;\n• gravar no Windows: nunca suspender, hibernar nem apagar a tela;\n• compartilhar só o endereço do sorter (" + Sorter + ") com os aparelhos da sua conta.\n" : "• usar o caminho até o sorter.\n";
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
        bandeja.Icon = SystemIcons.Application; bandeja.Text = "Ponte do Sorter - computador sempre ligado";
        ContextMenuStrip menu = new ContextMenuStrip();
        menu.Items.Add("Abrir", null, delegate { Mostrar(); });
        menu.Items.Add("Sair (o app deixa de segurar o computador)", null, delegate { sair = true; Close(); });
        bandeja.ContextMenuStrip = menu; bandeja.DoubleClick += delegate { Mostrar(); };
        bandeja.Visible = true;
        FormClosing += delegate(object o, FormClosingEventArgs e)
        {
            if (sair || e.CloseReason != CloseReason.UserClosing) return;
            e.Cancel = true; Hide();
            bandeja.ShowBalloonTip(4000, Nome, "Continuo aberto aqui, mantendo o computador ligado.", ToolTipIcon.Info);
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
                k.SetValue("DisplayName", Nome); k.SetValue("DisplayVersion", "1.2.0"); k.SetValue("Publisher", "J&T MG CGE");
                k.SetValue("InstallLocation", Destino()); k.SetValue("DisplayIcon", ExeInstalado());
                k.SetValue("UninstallString", "\"" + ExeInstalado() + "\" --desinstalar");
                k.SetValue("NoModify", 1, RegistryValueKind.DWord); k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            }
            if (EhEmpresa) using (RegistryKey r = Registry.CurrentUser.CreateSubKey(ChaveInicio)) r.SetValue(Pasta, "\"" + ExeInstalado() + "\" --auto");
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
    [STAThread]
    static void Main(string[] args)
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
#if EMPRESA
        bool automatico = args.Length > 0 && args[0] == "--auto";   // aberto pelo Windows no login: sem perguntas, escondido
        if (!automatico && !Administrador())
        {
            if (MessageBox.Show("Este app precisa ser aberto como administrador para ligar a ponte.\n\nAbrir como administrador agora?", Nome, MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
            {
                try { Process.Start(new ProcessStartInfo(Application.ExecutablePath, args.Length > 0 ? args[0] : "") { UseShellExecute = true, Verb = "runas" }); return; }
                catch { }
            }
        }
#endif
#if EMPRESA
        // uma cópia só: o app pode já estar escondido perto do relógio (aberto no login)
        bool primeiraCopia = true; Mutex unico = null;
        try { unico = new Mutex(true, "Local\\" + Pasta, out primeiraCopia); } catch (UnauthorizedAccessException) { primeiraCopia = false; }
        if (!primeiraCopia && !(args.Length > 0 && args[0] == "--desinstalar"))
        {
            if (!automatico) MessageBox.Show("O app já está aberto, no ícone perto do relógio. Dê dois cliques nele.\n\nPara abrir como administrador, antes use \"Sair\" nesse ícone.", Nome, MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
#endif
        Janela janela = new Janela();
#if EMPRESA
        if (automatico) { janela.WindowState = FormWindowState.Minimized; janela.ShowInTaskbar = false; janela.Shown += delegate { janela.Hide(); }; }
#endif
        if (args.Length > 0 && args[0] == "--desinstalar") janela.Shown += delegate { janela.Desinstalar(); };
        Application.Run(janela);
#if EMPRESA
        GC.KeepAlive(unico);
#endif
    }
}
