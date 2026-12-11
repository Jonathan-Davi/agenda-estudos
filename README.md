# Agenda de Estudos

App: https://agenda-estudos-gamma.vercel.app

PWA pessoal para organizar os estudos da faculdade e do concurso: trilhas, matérias e edital, agenda semanal,
prazos, timer Pomodoro, registro de questões e backup. Funciona offline e guarda tudo no próprio aparelho
(IndexedDB). O planejamento completo está em [PLANO.md](PLANO.md).

## Rodar no computador

Precisa do Node 22 ou mais novo.

```powershell
npm install
npm run dev
```

Abre em http://localhost:5173. Para testar com dados prontos, use **Ajustes → Carregar dados de exemplo**
(o ícone de engrenagem na tela Hoje).

| Comando           | O que faz                                      |
| ----------------- | ---------------------------------------------- |
| `npm run dev`     | servidor de desenvolvimento                    |
| `npm test`        | testes (Vitest)                                |
| `npm run build`   | checa os tipos e gera a versão final em `dist/` |
| `npm run preview` | serve o `dist/` para testar a versão final     |

## Publicar (Vercel)

O deploy é automático: cada `git push` na `main` gera uma versão nova. A configuração fica em `vercel.json`
(todas as rotas caem no `index.html`, e o `sw.js` nunca fica em cache, para as atualizações chegarem).

Configuração inicial, uma vez só:

1. Entre em https://vercel.com com a conta do GitHub.
2. **Add New → Project**, escolha o repositório `agenda-estudos` e clique em **Deploy** (a Vercel reconhece o Vite sozinha).

Quando sai uma versão nova, o app aberto mostra o aviso "Nova versão disponível" com o botão para atualizar.

## Instalar no celular

- **Android (Chrome):** abra o endereço da Vercel, menu ⋮ → **Instalar app**.
- **iPhone (Safari):** abra o endereço, botão Compartilhar → **Adicionar à Tela de Início**.

Depois de instalado, o app abre em tela cheia e funciona sem internet.

## Seus dados

Tudo fica só no aparelho onde você usa o app; não há servidor nem conta. Para não perder nada, exporte de vez em
quando um backup em **Ajustes → Exportar backup** e guarde o arquivo (Drive, computador). Para passar os dados
para outro aparelho, exporte em um e use **Restaurar backup** no outro.
