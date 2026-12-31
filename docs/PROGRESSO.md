# Progresso — Lume Desktop

Atualizado em 31/12/2026.

## Objetivo
- Desktop personalizável para Windows ligado ao Juki Organizer, com dock de apps e faixa superior como destaques.
- Arte e ícones próprios.
- A especificação completa fica fora do repositório público (está na cópia local do projeto).

## Ideias anotadas
- Janela de arquivos do próprio Lume (estilo Windows 11, tema Lago), sem alterar o Explorador de Arquivos.

## Feito
- Entrega 1: bandeja, painel, tema Lago (com sólido/alto contraste), relógio, Hoje, lista completa,
  edição de posição, armazenamento local, recuperação, primeiro uso, instância única.
- Antecipado: dock, faixa superior (mídia, Hoje, foco, atalhos), iniciar com o Windows.
- Juki: login, cache, fila offline, gravação com controle de versão, cópias de recuperação.

## Estado real
- Núcleo: compila, 14/14 testes. **App WPF: escrito, nunca compilado** (ambiente Linux sem os pacotes da Microsoft).
- Próximo passo: compilar (`compilar.cmd` no PC, ou o workflow `.github/workflows/lume.yml`), corrigir erros,
  rodar `docs/ROTEIRO-TESTE.md`.

## Decisões
- Sem pacotes de terceiros: SQLite do Windows via P/Invoke; MVVM próprio; testes em console.
- Juki é um documento JSON por pessoa (`app_state`, `save_app_state` com `p_base_rev`). O Lume aplica
  alterações pequenas e idempotentes (`TaskOp`) e preserva o resto. `version` precisa ser 1.
- Com o Juki conectado, tarefas novas vão para o Juki. Tarefas locais anteriores continuam locais.
- Recorrência é porte de `src/domain/recurrence.ts`; se o site mudar, atualizar `Recurrence.cs` e `TaskDocument.cs`.

## Próximas entregas
1. Corrigir o que o teste no PC mostrar.
2. Temas Papel/Ameixa, papel de parede, calendário, fotos, notas, perfis.
3. Volume na faixa, letras (se houver fonte autorizada), mascote importável.
4. Do Juki: agenda, shows (contagem), wishlist, leituras ("Continuar"), notas.
