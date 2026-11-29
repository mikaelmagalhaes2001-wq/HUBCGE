# Hub CGE · versão site

A extensão foi convertida para rodar como **site**. A lógica dos módulos ficou igual. A diferença está nas camadas abaixo:

| Arquivo | O que faz |
|---|---|
| `web/shim.js` | Carregado primeiro em todas as páginas. Recria `chrome.storage`, `runtime` (mensagens), `tabs`, `scripting`, `alarms`, `notifications`, `downloads` e `offscreen` no navegador comum. Também pede o token do JMS na primeira visita. |
| `web/bg.html` | Faz o papel do `background.js` da extensão (NF-e, Sorter, Piso, Sacas, Wesley). Roda num quadro oculto, em uma aba só por vez. |
| `api/proxy.mjs` | Proxy (Vercel Function). Repassa as chamadas ao `gw.jtjms-br.com` com Origin/Referer do JMS, como a extensão fazia, e atende os serviços sem CORS (consultadanfe, Techis, Feishu, webhooks). Só aceita destinos da lista e chamadas do próprio site. |
| `vercel.json` | Coloca a função em São Paulo (`gru1`), perto do JMS, com até 60 s por chamada. |

## Token
- Na primeira visita aparece a tela **Token de acesso do JMS**. Para pegar o token: no JMS, F12 → Console → `localStorage.YL_TOKEN`.
- Para trocar o token: botão **Trocar token** no menu lateral ou módulo **Token**.
- Se o JMS recusar o token (expirado), a tela de token volta sozinha.
- O que a extensão fazia "dentro da aba do JMS" agora roda direto no site com esse token, sem abrir a aba.

## Publicar (Vercel)
1. vercel.com → **Add New… → Project** → importe o repositório `HUBCGE` do GitHub.
2. Framework: **Other**. Build command: vazio. Output directory: vazio (raiz).
3. **Deploy**. O site abre em `https://<projeto>.vercel.app` e vai direto para o Hub.

## Limitações conhecidas
- **Sorter (10.1.164.9)**: rede local. O site chega nele pela ponte do Tailscale (abaixo).
- Automações que clicavam em botões das telas do JMS para "aprender" cabeçalhos foram trocadas pelos cabeçalhos padrão, que os módulos já tinham.
- A extensão (`manifest.json`, `background.js`, `bridge.js`) continua no repositório e funciona como antes.

## Sorter pelo Tailscale
A ponte que já existe continua igual: o PonteSorterEmpresa compartilha o 10.1.164.9 na tailnet e o PonteSorterCasa conecta o computador.
O navegador não deixa um site https chamar `http://10.1.164.9`, por isso o **PonteSorterCasa 1.3** também atende o site em
`http://127.0.0.1:8790`, só neste computador, e repassa ao sorter pelo Tailscale (cookie/CSRF da sessão, só consulta, `/sortercmd` bloqueado).
1. Abra o PonteSorterCasa 1.3 (ele passa a abrir sozinho com o Windows, perto do relógio).
2. Clique em **Copiar chave do site**.
3. No site: **Token → Ponte do sorter** → cole a chave → **Salvar e testar**. O endereço `http://127.0.0.1:8790` já vem preenchido.
Na máquina da empresa nada muda.

### Jeito mais simples: PONTE-SITE.cmd (sem exe)
No seu computador (com o Tailscale da ponte conectado), dê dois cliques em `ponte-sorter/PONTE-SITE.cmd` **uma vez**.
Ele instala a ligação com o site, que passa a abrir escondida sempre que o Windows inicia, e já copia a chave.
No site: **Token → Ponte do sorter** → cole a chave → **Salvar e testar**. Para remover: `PONTE-SITE.cmd remover`.

Observação: o `PONTE-SITE.cmd` usa a porta **8791** (o app PonteSorterCasa usa a 8790), para as duas não brigarem.
