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
- **Sorter (10.1.164.9)**: é rede local. Nem o site (https) nem o proxy na nuvem alcançam esse endereço. Os módulos Sorter e a coleta do sorter no Análises Wesley precisam de uma ponte (ver Tailscale Funnel).
- Automações que clicavam em botões das telas do JMS para "aprender" cabeçalhos foram trocadas pelos cabeçalhos padrão, que os módulos já tinham.
- A extensão (`manifest.json`, `background.js`, `bridge.js`) continua no repositório e funciona como antes.
