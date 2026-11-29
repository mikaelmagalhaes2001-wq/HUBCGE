# Gera ponte-sorter/PONTE-SITE.cmd a partir da classe PonteSite de PonteSorterApp.cs (mesmo código da ponte do app).
# Uso (na raiz do repositório): python3 ponte-sorter/codigo/gerar-ponte-site.py
import re, unicodedata
cmd = open('ponte-sorter/PONTE-SITE.cmd', encoding='ascii', newline='').read().replace('\r\n', '\n')
src = open('ponte-sorter/codigo/PonteSorterApp.cs', encoding='utf-8-sig').read()
cls = 'public ' + src[src.index('static class PonteSite'):].rstrip()
cls = cls.replace('    static void Log(string t) { Action<string> r = Registro; if (r != null) r(t); }',
                  '    static void Log(string t) { Action<string> r = Registro; if (r != null) r(t); else Console.WriteLine(DateTime.Now.ToString("HH:mm:ss") + "  " + t); }')
cls = unicodedata.normalize('NFKD', cls).encode('ascii', 'ignore').decode()
usings = ''.join('using %s;\n' % u for u in ['System', 'System.Collections.Generic', 'System.IO', 'System.Net', 'System.Net.Sockets',
                                              'System.Security.Cryptography', 'System.Text', 'System.Text.RegularExpressions', 'System.Threading'])
i = cmd.index("$codigo = @'\n") + len("$codigo = @'\n"); j = cmd.index("\n'@\n", i)
cmd = cmd[:i] + usings + '\n' + cls + cmd[j:]
open('ponte-sorter/PONTE-SITE.cmd', 'w', encoding='ascii', newline='').write(cmd.replace('\n', '\r\n'))
print('PONTE-SITE.cmd gerado')
