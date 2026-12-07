# juki · organizador da vida

App pessoal em português do Brasil para organizar tarefas, faculdade, trabalho, o Shoyo, finanças, notas e shows/viagens. Funciona no celular, no iPad e no computador, com tema claro e escuro.

> **Nesta etapa o app não usa Supabase nem nenhum servidor.** Tudo fica salvo no próprio navegador (IndexedDB). Para levar os dados para outro aparelho, use **Configurações → Exportar backup (JSON)** e importe no outro.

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

### Trocar para Supabase depois

Toda leitura e escrita passa por `src/services/index.ts`:

```ts
export const dataRepo: DataRepository = new LocalDataRepository();
export const fileRepo: FileRepository = new LocalFileRepository();
```

Para migrar, crie `SupabaseDataRepository` e `SupabaseFileRepository` que implementem as mesmas interfaces de `repository.ts` (`load`, `save`, `clear`, `put`, `get`, `remove`, `listIds`) e troque essas duas linhas. O backup JSON serve para importar os dados locais para o banco. A pasta `supabase/` guarda SQL de uma versão anterior e **não é usada** por este app.

## Notificações — o que funciona e o que não

- Com o app aberto (ou instalado e em segundo plano recente), os lembretes aparecem como notificação do sistema, depois de você permitir em **Notificações → Permitir notificações**.
- Antecedência, repetição (no máximo 3 vezes) e horário silencioso são configuráveis.
- Medicamentos **nunca** são marcados sozinhos: a notificação abre a dose para você confirmar com o horário real.
- **iPhone/iPad:** o Safari só permite notificações se o app for adicionado à Tela de Início (Compartilhar → Adicionar à Tela de Início, iOS 16.4+), e mesmo assim o iOS pode atrasar ou não entregar avisos com o app fechado.
- Avisos com o app totalmente fechado exigem **Web Push**, que precisa de um servidor. O service worker já está preparado (`public/sw.js`, evento `push`), mas o envio só vai existir quando houver backend.

## Arquivos

Anexos (PDF, imagens, documentos, até 20 MB cada) ficam no IndexedDB deste navegador. Eles entram no backup JSON se você ligar "Incluir arquivos no backup". Limpar os dados do site no navegador apaga tudo, então faça backup.
