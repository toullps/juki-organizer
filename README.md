# juki · organizador da vida

App pessoal em português do Brasil para organizar tarefas, faculdade, trabalho, o Shoyo, finanças, notas e shows/viagens. Funciona no celular, no iPad e no computador, com tema claro e escuro.

> **Conta e nuvem:** o app usa o Supabase para login (e-mail e senha) e para guardar os dados e arquivos de cada conta. Tudo também fica salvo no aparelho (IndexedDB), então o app abre e funciona sem internet e sincroniza quando a conexão volta.

## Como rodar

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testes de medicamentos, faturas, acertos, recorrência e eventos
npm run build      # gera a pasta dist/
npm run zip        # gera organizador-cloudflare-pages.zip a partir de dist/
```

Requer Node 20 ou mais novo.

## Publicar no Cloudflare Pages (envio direto, sem GitHub)

1. Rode `npm run build` e depois `npm run zip`, ou use o ZIP já entregue.
2. Entre em dash.cloudflare.com → **Workers & Pages** → **Create** → aba **Pages** → **Upload assets**.
3. Dê um nome ao projeto e arraste o ZIP (ou a pasta `dist/`). Clique em **Deploy site**.
4. Para atualizar depois: abra o projeto → **Create deployment** → envie o novo ZIP.

Não há `404.html` de propósito: assim o Cloudflare Pages trata o site como SPA e qualquer endereço (ex.: `/shoyo`) abre o app. O arquivo `_headers` impede cache antigo do `sw.js` e do `index.html`.

## Dados de exemplo

Na primeira abertura o app carrega dados **fictícios** (marcados com a etiqueta "exemplo fictício"): tarefas, matérias, medicamentos do Shoyo, contas, cartões e shows. Para começar do zero: **Configurações → Apagar tudo e começar do zero**.

## Arquitetura

```
src/
  types/        tipos de todas as entidades (AppData)
  domain/       regras puras e testadas: datas, recorrência, medicamentos,
                faturas, acertos, eventos, notificações
  services/     camada de dados: repository.ts (interfaces),
                localRepository.ts (IndexedDB), files.ts, backup.ts, notifier.ts
  state/        store (React context), ações, seletores
  components/   UI compartilhada, layout, tarefas, calendário, arquivos, notas
  features/     uma pasta por área (dashboard, tasks, school, work, pet,
                finance, shows, notifications, settings...)
```

- Valores em dinheiro são **centavos inteiros** (sem erros de arredondamento).
- Datas em `AAAA-MM-DD` e horários `HH:mm` locais; a tela mostra DD/MM/AAAA e 24 h.
- Tarefas recorrentes guardam o histórico de cada ocorrência (concluída, cancelada, movida); nada é apagado automaticamente.
- Medicamentos: a programação nunca é deslocada por atraso; dose esquecida vira "precisa de revisão", sem dobrar dose e sem orientação médica.
- Faturas: compra antes do dia de fechamento entra na fatura do mês; no dia do fechamento ou depois, na seguinte. Parcelas dividem os centavos (o resto vai na 1ª).
- Gastos de shows/viagens viram conta a pagar ou compra no cartão **vinculada** ao evento, sem duplicar valores.

### Supabase

- SQL: `supabase/migrations/001_juki_inicial.sql` (rode uma vez no SQL Editor; pode rodar de novo sem apagar dados). Cria a tabela `app_state` (um documento JSON por pessoa, com RLS), a função `save_app_state` e o bucket privado `arquivos` (cada pessoa só acessa a pasta `<user_id>/`).
- Em **Authentication → URL Configuration**, Site URL `https://juki-organizer.pages.dev` e Redirect URLs `https://juki-organizer.pages.dev/**` e `https://*.juki-organizer.pages.dev/**`.
- URL e chave publishable ficam em `src/services/supabase.ts` (ou nas variáveis de `.env.example`). A chave publishable é pública por natureza; quem protege os dados são as políticas RLS.
- Depois de criar sua conta, dá para desligar novos cadastros em **Authentication → Sign In / Providers → Allow new users to sign up**.
- `save_app_state` só grava se a versão na nuvem for a mesma que o aparelho leu por último. Se outro aparelho gravou antes, o app pergunta qual versão manter, em vez de sobrescrever.
- **Wishlist (foto, nome e preço do link):** a Edge Function `supabase/functions/link-preview/index.ts` lê a página da loja (JSON-LD, Open Graph, meta de preço) e devolve a foto para ser guardada no Storage. Crie em **Edge Functions → Deploy a new function → Via Editor**, com o nome `link-preview`, cole o arquivo e mantenha **Verify JWT** ligado. Sem ela, a wishlist funciona normalmente, só sem o preenchimento automático. Algumas lojas bloqueiam leitura automática; aí é só preencher à mão.
- `VITE_CLOUD=off npm run build` gera uma versão só local, sem login.
- A pasta `supabase/antigo/` guarda SQL da versão anterior do app e não é usada.

## Notificações — o que funciona e o que não

- Com o app aberto (ou instalado e em segundo plano recente), os lembretes aparecem como notificação do sistema, depois de você permitir em **Notificações → Permitir notificações**.
- Antecedência, repetição (no máximo 3 vezes) e horário silencioso são configuráveis.
- Medicamentos **nunca** são marcados sozinhos: a notificação abre a dose para você confirmar com o horário real.
- **iPhone/iPad:** o Safari só permite notificações se o app for adicionado à Tela de Início (Compartilhar → Adicionar à Tela de Início, iOS 16.4+), e mesmo assim o iOS pode atrasar ou não entregar avisos com o app fechado.
- Avisos com o app totalmente fechado exigem **Web Push**, que precisa de um servidor. O service worker já está preparado (`public/sw.js`, evento `push`), mas o envio só vai existir quando houver backend.

## Arquivos

Anexos (PDF, imagens, documentos, até 20 MB cada) vão para o Storage do Supabase e ficam com uma cópia no aparelho. Sem internet, o envio fica na fila e é refeito quando a conexão volta. O backup JSON pode incluir os arquivos.
