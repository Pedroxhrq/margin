# margin.

[English](#english) · [Português (Brasil)](#português-brasil)

## English

**A little space to think.** Margin is an annotated calculator workbench. Give each scenario a movable note, keep context beside the numbers, and connect calculations without leaving your board.

Static HTML, CSS, and JavaScript, ready for GitHub Pages and repository subpaths. No runtime dependencies, account, analytics, backend, or API key. Fonts and icons are bundled locally. Currency conversion requests a public quote only when you click **Convert**.

### Run locally

Requires Node.js 20 or newer. Running the app needs no installation:

```sh
npm run dev
```

Open **http://127.0.0.1:4173/**. In Windows PowerShell with script execution disabled, use `npm.cmd run dev` or `node scripts/serve.mjs`. Serve the files over HTTP: opening `index.html` directly does not consistently support JavaScript modules.

### Your workbench

- Create boards with titles, descriptions, and independent calculators and canvas positions. The first visit opens four editable examples. **After the trip** subtracts **A weekend away** from **Monthly rhythm**. Change the nightly rate to see the remaining $600 update.
- Each line has a main operation on the left, an expression in the center, and an annotation on the right. Currency and operator choices use the same themed menus as the rest of Margin.
- Drag a calculator by its top edge. Drag its bottom-right corner to resize it. Double-click the corner or focus it and press Enter to fit the card to its contents. Focus either handle and use arrow keys; hold Shift for larger steps. Short cards scroll their contents while keeping totals visible. **Calculator options → Reset size** restores the original width and automatic height.
- Drag the divider between **Expression** and **Annotation** to resize those columns independently in each calculator. The divider reserves space for the longest expression, including calculator references. Formulas wider than the available space wrap. Arrow keys adjust the focused divider, Shift increases the step, Home/End select its limits, and double-click resets the proportions. Column widths are saved, copied, exported, and undoable. Escape cancels an unfinished drag.
- Drag the dotted grip beside an annotation to reorder a line. Click it for move options, or focus it and use the Up and Down arrows. Operators, annotations, and linked totals move with their line.
- Annotations wrap and expand automatically. List view, mobile screens, and print show the full contents; returning to freeform view restores each card's saved size.
- Use **Link total** or type `@` in an expression to reuse another calculator's total.
- Choose **Catppuccin Latte, Frappé, Macchiato, or Mocha**. The favicon follows the theme. Six accent colors identify calculators. Frappé is the default.
- Switch the interface between **English** and **Português (Brasil)**. Titles, descriptions, notes, and formulas stay as you wrote them. Starter examples are translated only for a fresh workspace.
- Collapse the compact sidebar, duplicate scenarios, copy totals, arrange cards with **Tidy up**, or use **Fit all** and list view. Zoom controls remain above the cards.
- New boards start at **100%**, with the compact board scale previously shown at 90%. Zoom buttons and Ctrl/Cmd + scroll use **10% steps**, from 20% to 200%. Fit all selects a fitting 10% step. Click the percentage to return to 100%; saved views retain their zoom. Native layout zoom keeps text sharp.

### Calculations and number formats

Margin evaluates each expression first, using normal mathematical precedence, then applies its left-hand operation to the running total from top to bottom.

| Operation | Expression | Result |
| --- | --- | --- |
| `=` | `100` | Set the total to 100 |
| `+` | `3 × 20` | Add 60: 160 |
| `−` | `15` | Subtract 15: 145 |
| `×` | `1.2` | Multiply: 174 |
| `÷` | `2` | Divide: 87 |

Supported examples include `24 * 8 + 50`, `(300 + 50) / 2`, `2 ^ 3`, `1e3`, and `150 × 20%`. Both `* / -` and `× ÷ −` work. Percentages are fractions: `20%` is `0.2`; to increase a running total by 20%, multiply by `1.2`.

The **Numbers / Entrada** control above the canvas sets both input separators and result formatting for that board:

| Format | Example | Meaning of `1.234` |
| --- | --- | --- |
| Period decimals | `1,234.56` | 1.234 |
| Comma decimals | `1.234,56` | 1234 |

Switching formats converts recognized numeric literals without losing their digits or value, including numbers in unfinished formulas. Calculator mention names remain untouched. Numbers with invalid separators stay as typed and are interpreted using the new format; a message asks you to review the lines. This lets you correct a number entered in the other convention without being trapped by an invalid formula. Undo restores the previous expressions and format together.

New boards use the interface language's convention. Legacy boards retain period decimals. Changing only the interface language preserves the board's number format and formulas. Empty lines are ignored; invalid expressions, division by zero, and broken references withhold the total until corrected. User expressions are parsed, never executed as JavaScript.

The currency menu supports plain numbers, USD, EUR, GBP, BRL, and JPY. It labels and formats the original total without rewriting expressions. Copying a total or conversion uses full precision and the board’s decimal separator, without grouping or a currency symbol. You can paste it directly into another expression on the same board. Display rounds ordinary numbers to at most six decimal places and currencies to two (JPY to zero). JavaScript floating-point limits apply: `0.1 + 0.2` has the underlying value `0.30000000000000004`, displayed as `0.3`. Margin is not an arbitrary-precision decimal accounting engine.

### Linked calculator totals

Type `@`, search by calculator title, then click a suggestion or use the arrow keys and Enter/Tab. **Link total** starts a mention in the last line. For example:

```text
@[Monthly budget] × 20%
```

The mention uses the source calculator's **original numeric total**, not its converted currency result. It updates immediately when that source or any upstream calculation changes. Links work within the same board and can be combined with other operations, percentages, and mentions. They do not perform implicit currency conversion.

Each selected mention remembers its own calculator, even when two mentions in the same expression have the same label. Renaming a source preserves both its link and its original label. Duplicate titles are distinguished in the suggestions. Deleting a source, linking a source with an invalid calculation, or creating a circular reference displays an error instead of a partial total. Restoring the source with Undo restores the link. Duplicating a board or importing a backup remaps links to the copied calculators. Duplicating one calculator retains its links to existing sources.

### Reais and dollars

1. Click **Convert** beside a calculator's currency menu, or **Calculator options → Convert currency**.
2. Choose **R$ → US$** or **US$ → R$**. This configures the source currency and shows a conversion panel; it does not request a rate.
3. Click **Convert** in that panel to fetch the latest quote and convert the current total.

Both the original total and conversion panel remain visible. After changing the amount or a linked total, click Convert again. The result and quote **never refresh automatically** on a timer, page load, focus, reconnect, or board switch. If an amount changes while a request is pending, the panel asks for another click instead of silently converting a different amount. Each conversion captures its own quote; converting one card does not update another card's result.

Quotes come directly over HTTPS from [AwesomeAPI](https://docs.awesomeapi.com.br/api-de-moedas). Margin uses the midpoint of the bid and ask: multiply USD by that rate for BRL, or divide BRL by it for USD. Fees, taxes, and a bank's own spread are excluded. The source and quote timestamp appear on the card in Brasília time; the tooltip shows the last successful check. An older quote is identified explicitly, including on weekends and holidays.

An unavailable service, malformed response, or timeout leaves ordinary calculations usable. Clicking Convert can use the last valid cached quote with a visible warning when a fresh request fails. With no valid quote, the converted result stays unavailable. Successful quotes are cached separately from workspace data. Conversion preferences persist through reloads, backups, duplicates, and undo; converted results are session-only and require a new click after reload. Changing the source between BRL and USD changes the direction; choosing another currency disables conversion. Converted cards have a 360 px minimum height.

Only the public USD/BRL pair is requested, never your amounts, expressions, or notes. Concurrent clicks can share an in-flight request. No backend, secret, or build-time quote is needed for GitHub Pages.

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `N` | New calculator |
| `Enter` / `Shift + Enter` in a line | Next line / insert a line below |
| `@`, then arrows and `Enter` or `Tab` | Insert a calculator total |
| `V` / `H` | Select / pan tool |
| `Space + drag` | Temporarily pan the canvas |
| `Ctrl + scroll` / `⌘ + scroll` | Zoom around the pointer |
| `F` | Fit all calculators |
| `Ctrl + Z` / `⌘ + Z` | Undo |
| `Ctrl + Y` / `Ctrl + Shift + Z` | Redo |
| `Ctrl + D` / `⌘ + D` | Duplicate the selected calculator |
| `Delete` | Delete the selected calculator |
| Arrow keys on a handle; Shift for larger steps | Move, resize, or adjust columns |
| `?` | Help |
| `Escape` | Close a menu or cancel a drag |

Letter shortcuts do not interfere with typing. Inside text inputs, undo uses the browser's native text history; outside inputs, it uses workspace history. Pointer selections do not leave an outline around currency or operator controls; keyboard navigation retains visible focus.

### Saved work and backups

Workspaces autosave to this browser's `localStorage`. There are no accounts or synchronization between devices. Another browser, device, or origin has separate data; clearing site data removes saved work. Use **Export → Export workspace** for backups. **Import a workspace** adds boards. **Restore a backup** previews its contents before replacing the workspace, offers a download of the current version, and supports undo. **Print this board** produces a clean print layout.

Tabs on the same origin coordinate saves with Web Locks and check the saved revision before writing. Each tab remembers its open board across reloads. It receives saved content from other tabs and merges edits to different boards. Competing changes to the same board open **Review**, where you can download your version, load the saved version, or keep both as separate boards. Remote updates clear stale undo history. Pending edits attempt a separate recovery copy on hiding or closing the tab without overwriting the shared workspace; unambiguous recovery can resume automatically, while ambiguous copies are offered for review.

Recovery also depends on browser storage. If a restore fails, your current workspace and its undo history stay in place. You can cancel or retry the restore. Unreadable saved data is preserved; explicit restoration keeps the original under a separate key. Browsers without Web Locks keep the session usable and exportable. Appearance preferences are saved separately and are not replaced by workspace imports or undo.

Limits are **50 boards, 200 calculators per board, and 200 lines per calculator**. Import and export use the same structural limits; there is no smaller import-only size limit. A full 50-board backup can be restored. Undo keeps up to 60 snapshots within an 8 MiB budget, preserving the latest state even when a single workspace exceeds that budget. Changing a formula recalculates its card and any cards linked to it, including through other cards. Annotation edits leave totals alone.

### GitHub Pages

1. Add this directory to a GitHub repository, including `.github/workflows/pages.yml`. The existing `.gitignore` excludes `node_modules`, `.qa`, and `dist`.
2. Push to `main`.
3. Under **Settings → Pages → Build and deployment → Source**, choose **GitHub Actions**.
4. Run **Actions → Deploy Margin to GitHub Pages**, or push another commit.

The workflow installs test dependencies and Chromium, Firefox, and WebKit, runs unit tests, builds `dist/`, and checks the packaged site at a repository subpath before deployment. Relative paths support both `/` and `/<repository>/`. The deployment URL appears in the workflow and Pages settings. See [GitHub's custom Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

Build and preview the deployment locally:

```sh
npm run build
node scripts/serve.mjs --dist --port 4174 --base /margin/
```

Open **http://127.0.0.1:4174/margin/**. The contents of `dist/` also work on other static hosts.

### Verification and source map

```sh
npm test
npm install
npx playwright install chromium firefox webkit
npm run test:browser
```

Browser tests expect the local preview to be running. For packaged checks, run `npm run build` and `node scripts/test-browsers.mjs --serve-dist`; this starts and stops its own port-4174 server and leaves port 4173 alone. `npm run test:cross-browser` runs the shared cross-browser scenarios; `node scripts/test-browsers.mjs --currency-only` focuses on conversion. `MARGIN_TEST_URL` can point to another preview URL.

Tests cover arithmetic, precision, linked totals and cycles, backup remapping, number conventions, custom menus, pointer and keyboard resizing, zoom layering, themes, localization, mobile/print layout, concurrent tabs, recovery, large backups, and a 100-card/2,000-row workspace. Currency checks use controlled API responses to verify manual-only requests, failure/cache behavior, both directions, and edits during requests. Browser contexts use isolated storage, leaving your normal workspace untouched. Screenshots go to `.qa/`.

| Files | Purpose |
| --- | --- |
| `index.html`, `styles.css` | Shell, typography, and responsive layout |
| `themes.css`, `appearance.js` | Palettes, favicon, and appearance before first paint |
| `app.mjs` | State, editing, menus, and module wiring |
| `math.mjs`, `references.mjs`, `mentions.mjs` | Arithmetic, dependency resolution, and mention picker |
| `canvas.mjs`, `columns.mjs`, `card-layout.mjs`, `line-order.mjs` | Movement, zoom, card and column resizing |
| `dom.mjs` | DOM reuse and batched text sizing |
| `model.mjs` | Workspace model, examples, and validation |
| `storage.mjs`, `history.mjs`, `backups.mjs` | Coordinated saves, recovery, undo, and JSON backups |
| `exchange-rates.mjs`, `currency-conversion.mjs` | Quote validation/cache and manual conversion |
| `i18n.mjs` | English and Brazilian Portuguese copy and help |
| `icons.mjs`, `assets/` | Local icons, fonts, and licenses |
| `scripts/`, `tests/`, `.github/workflows/pages.yml` | Preview, packaging, verification, and deployment |

Colors: [Catppuccin](https://github.com/catppuccin/catppuccin) and its [official palettes](https://github.com/catppuccin/palette). [DM Sans](https://github.com/googlefonts/dm-fonts) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) are bundled under the SIL Open Font License; license texts are in `assets/fonts/`.

---

## Português (Brasil)

**Um espaço para pensar.** Margin é uma bancada de calculadoras com anotações. Dê uma nota móvel a cada cenário, mantenha o contexto ao lado dos números e conecte cálculos no mesmo quadro.

HTML, CSS e JavaScript estáticos, prontos para o GitHub Pages e caminhos de repositório. Sem dependências em produção, conta, analytics, servidor ou chave de API. Fontes e ícones são locais. A conversão consulta uma cotação pública somente quando você clica em **Converter**.

### Executar localmente

Requer Node.js 20 ou superior. Não é necessário instalar dependências para abrir o aplicativo:

```sh
npm run dev
```

Acesse **http://127.0.0.1:4173/**. No PowerShell com execução de scripts desabilitada, use `npm.cmd run dev` ou `node scripts/serve.mjs`. Sirva os arquivos por HTTP: abrir `index.html` diretamente não oferece suporte consistente aos módulos JavaScript.

### Sua bancada

- Crie quadros com título, descrição, calculadoras e posições independentes. Na primeira visita, o quadro abre com quatro exemplos editáveis. **Depois da viagem** subtrai **Um fim de semana fora** de **Ritmo do mês**. Altere o valor da diária e veja como muda o saldo de US$ 600.
- Cada linha tem uma operação principal à esquerda, uma expressão no centro e uma anotação à direita. Moedas e operadores usam os mesmos menus temáticos do restante do Margin.
- Arraste a borda superior para mover a calculadora e o canto inferior direito para redimensionar. Clique duas vezes no canto ou foque a alça do canto e pressione Enter para ajustar a calculadora ao conteúdo. Foque uma alça e use as setas; segure Shift para passos maiores. Calculadoras baixas permitem rolar o conteúdo sem perder o total. **Opções da calculadora → Restaurar tamanho** recupera a largura original e a altura automática.
- Arraste a divisória entre **Expressão** e **Anotação** para ajustar as colunas de cada calculadora. A divisória reserva espaço para a expressão mais longa, inclusive referências a outras calculadoras. Fórmulas mais largas que o espaço disponível ocupam mais de uma linha. Com a divisória focada, use as setas, Shift para passos maiores e Home/End para os limites. Clique duas vezes para restaurar as proporções. As larguras são salvas, copiadas e exportadas, com suporte a desfazer. Escape cancela um arraste em andamento.
- Arraste a alça de pontos ao lado da anotação para reordenar uma linha. Clique na alça para ver as opções ou use as setas para cima e para baixo com a alça selecionada. O operador, a anotação e os vínculos acompanham a linha.
- Anotações quebram linhas e crescem automaticamente. Lista, telas pequenas e impressão mostram todo o conteúdo; a visualização livre recupera os tamanhos salvos.
- Use **Vincular total** ou digite `@` em uma expressão para reutilizar o total de outra calculadora.
- Escolha **Catppuccin Latte, Frappé, Macchiato ou Mocha**. O favicon acompanha o tema. Seis cores de destaque identificam as calculadoras. Frappé é o padrão.
- Alterne a interface entre **English** e **Português (Brasil)**. Títulos, descrições, anotações e fórmulas continuam como você escreveu. Os exemplos são traduzidos apenas ao criar uma área de trabalho nova.
- Recolha a barra lateral compacta, duplique cenários, copie totais, organize as notas com **Organizar** ou use o enquadramento e a lista. Os controles de zoom ficam à frente das calculadoras.
- Novos quadros começam em **100%**, com a escala compacta antes exibida em 90%. Botões e Ctrl/Cmd + rolagem usam passos de **10%**, de 20% a 200%. O enquadramento escolhe um passo que comporte as notas. Clique na porcentagem para voltar a 100%; quadros salvos mantêm seu zoom. O zoom nativo preserva a nitidez do texto.

### Cálculos e formatos numéricos

O Margin calcula cada expressão pela precedência matemática usual e depois aplica a operação à esquerda ao total acumulado, de cima para baixo.

| Operação | Expressão | Resultado |
| --- | --- | --- |
| `=` | `100` | Define o total como 100 |
| `+` | `3 × 20` | Soma 60: 160 |
| `−` | `15` | Subtrai 15: 145 |
| `×` | `1,2` | Multiplica: 174 |
| `÷` | `2` | Divide: 87 |

Exemplos aceitos: `24 * 8 + 50`, `(300 + 50) / 2`, `2 ^ 3`, `1e3` e `150 × 20%`. Tanto `* / -` quanto `× ÷ −` funcionam. Porcentagens são frações: `20%` equivale a `0,2`; para aumentar o total em 20%, multiplique por `1,2`.

O controle **Entrada / Numbers**, acima das calculadoras, define os separadores de entrada e a formatação dos resultados daquele quadro:

| Formato | Exemplo | Significado de `1.234` |
| --- | --- | --- |
| Ponto decimal | `1,234.56` | Um inteiro e 234 milésimos |
| Vírgula decimal | `1.234,56` | Mil duzentos e trinta e quatro |

Ao trocar, números reconhecidos são convertidos sem perder dígitos nem alterar seus valores, mesmo em fórmulas incompletas. Nomes de calculadoras mencionadas não mudam. Números com separadores inválidos ficam como digitados e passam a usar o novo formato; uma mensagem pede a revisão das linhas. Assim você pode corrigir uma entrada feita na outra convenção sem ficar preso a uma fórmula inválida. Desfazer recupera as expressões e o formato anterior juntos.

Novos quadros usam a convenção do idioma da interface. Quadros antigos mantêm o ponto decimal. Mudar apenas o idioma preserva o formato numérico e as fórmulas do quadro. Linhas vazias são ignoradas; expressões inválidas, divisão por zero e vínculos quebrados suspendem o total até a correção. Expressões são interpretadas por um analisador próprio, nunca executadas como JavaScript.

O menu de moeda oferece números sem moeda, USD, EUR, GBP, BRL e JPY. Ele identifica e formata o total original sem reescrever expressões. Ao copiar um total ou uma conversão, o Margin usa a precisão completa e o separador decimal do quadro, sem agrupar milhares nem incluir o símbolo da moeda. Você pode colar o valor diretamente em outra expressão do mesmo quadro. A exibição arredonda números comuns para até seis casas e moedas para duas (JPY para zero). Valem os limites de ponto flutuante do JavaScript: `0,1 + 0,2` tem valor interno `0.30000000000000004`, exibido como `0,3`. Margin não é um sistema contábil decimal de precisão arbitrária.

### Totais vinculados

Digite `@`, procure pelo título e clique em uma sugestão, ou use as setas e Enter/Tab. **Vincular total** inicia uma menção na última linha. Por exemplo:

```text
@[Orçamento mensal] × 20%
```

A menção usa o **total numérico original** da origem, sem usar sua conversão de moeda. Ela acompanha imediatamente as alterações da origem e dos cálculos que a alimentam. Os vínculos funcionam dentro do mesmo quadro e podem ser combinados com operações, porcentagens e outras menções. Não há conversão implícita de moeda.

Cada menção guarda a calculadora escolhida, mesmo quando duas menções na mesma expressão têm o mesmo nome. Renomear a origem preserva o vínculo e o rótulo original. Títulos repetidos são diferenciados nas sugestões. Excluir uma origem, usar uma origem com erro ou criar uma referência circular mostra um erro em vez de um total parcial. Restaurar a origem com Desfazer recupera o vínculo. Duplicar um quadro ou importar uma cópia redireciona os vínculos para as calculadoras copiadas. Duplicar uma calculadora mantém seus vínculos com as origens existentes.

### Reais e dólares

1. Clique em **Converter**, ao lado da moeda, ou em **Opções da calculadora → Converter moeda**.
2. Escolha **R$ → US$** ou **US$ → R$**. Isso define a moeda de origem e mostra o painel, sem consultar a cotação.
3. Clique em **Converter** nesse painel para buscar a cotação mais recente e converter o total atual.

O total original e o painel continuam visíveis. Depois de alterar um valor ou total vinculado, clique novamente. Resultado e cotação **nunca são atualizados automaticamente** por temporizador, abertura da página, foco, reconexão ou troca de quadro. Se o valor mudar durante uma consulta, o painel pede outro clique em vez de converter silenciosamente um valor diferente. Cada conversão guarda a cotação usada; converter uma nota não altera o resultado de outra.

As cotações vêm diretamente por HTTPS da [AwesomeAPI](https://docs.awesomeapi.com.br/api-de-moedas). O Margin usa a média entre compra e venda: multiplica USD pela taxa para obter BRL, ou divide BRL pela taxa para obter USD. Tarifas, impostos e o spread do banco não estão incluídos. A fonte e a data aparecem no cartão em horário de Brasília; a dica da data informa a última consulta bem-sucedida. Uma cotação anterior ao dia atual fica identificada, inclusive em fins de semana e feriados.

Falhas do serviço, respostas inválidas e tempo limite não impedem os cálculos comuns. Ao clicar em Converter, uma consulta que falhar pode usar a última cotação válida salva, com aviso visível. Sem cotação válida, o resultado convertido fica indisponível. Cotações são armazenadas separadamente da área de trabalho. Preferências de conversão acompanham recarregamento, cópias, duplicação e desfazer; resultados convertidos duram apenas na sessão e exigem novo clique após recarregar. Alternar a origem entre BRL e USD muda a direção; outra moeda desativa a conversão. Notas com conversão têm altura mínima de 360 px.

Somente o par público USD/BRL é consultado; valores, expressões e anotações não são enviados. Cliques simultâneos podem compartilhar uma consulta em andamento. O GitHub Pages não precisa de servidor, segredo ou cotação obtida na compilação.

### Atalhos de teclado

| Atalho | Ação |
| --- | --- |
| `N` | Nova calculadora |
| `Enter` / `Shift + Enter` em uma linha | Próxima linha / inserir abaixo |
| `@`, setas e `Enter` ou `Tab` | Inserir um total vinculado |
| `V` / `H` | Ferramenta de seleção / deslocamento |
| `Espaço + arrastar` | Deslocar a bancada temporariamente |
| `Ctrl + rolagem` / `⌘ + rolagem` | Zoom ao redor do cursor |
| `F` | Enquadrar todas as calculadoras |
| `Ctrl + Z` / `⌘ + Z` | Desfazer |
| `Ctrl + Y` / `Ctrl + Shift + Z` | Refazer |
| `Ctrl + D` / `⌘ + D` | Duplicar a calculadora selecionada |
| `Delete` | Excluir a calculadora selecionada |
| Setas em uma alça; Shift para passos maiores | Mover, redimensionar ou ajustar colunas |
| `?` | Ajuda |
| `Escape` | Fechar um menu ou cancelar um arraste |

Atalhos de letras não interferem na digitação. Dentro de campos de texto, desfazer usa o histórico nativo do navegador; fora deles, usa o histórico da área de trabalho. Seleções com o mouse não deixam contornos nos controles de moeda e operador; a navegação pelo teclado mantém o foco visível.

### Dados salvos e cópias

A área de trabalho é salva automaticamente no `localStorage` deste navegador. Não há contas nem sincronização entre dispositivos. Outro navegador, dispositivo ou origem tem dados separados; limpar os dados do site apaga o trabalho salvo. Use **Exportar → Exportar área de trabalho** para guardar cópias. **Importar uma área de trabalho** adiciona quadros. **Restaurar uma cópia** mostra seu conteúdo antes de substituir a área de trabalho, permite baixar a versão atual e oferece desfazer. **Imprimir este quadro** produz uma versão limpa para impressão.

Abas da mesma origem coordenam gravações com Web Locks e verificam a revisão salva antes de escrever. Cada aba lembra qual quadro estava aberto ao recarregar. Ela recebe as alterações salvas em outras abas e combina edições em quadros diferentes. Alterações concorrentes no mesmo quadro abrem a opção **Revisar**, que permite baixar sua versão, carregar a versão salva ou manter as duas em quadros separados. Atualizações remotas limpam históricos antigos. Ao ocultar ou fechar uma aba com mudanças pendentes, o aplicativo tenta salvar uma recuperação separada, sem substituir os dados compartilhados; uma recuperação inequívoca pode continuar automaticamente, enquanto cópias ambíguas são oferecidas para revisão.

A recuperação também depende do armazenamento do navegador. Se uma restauração falhar, a área de trabalho atual e seu histórico permanecem disponíveis. Você pode cancelar ou tentar restaurar de novo. Dados ilegíveis são preservados; uma restauração explícita guarda o original em outra chave. Navegadores sem Web Locks mantêm a sessão utilizável e exportável. Preferências de aparência são separadas e não são substituídas por importações ou desfazer.

Limites: **50 quadros, 200 calculadoras por quadro e 200 linhas por calculadora**. Importação e exportação usam os mesmos limites estruturais, sem um limite de tamanho menor só para importar. É possível restaurar uma cópia completa com 50 quadros. Desfazer mantém até 60 estados em um orçamento de 8 MiB, preservando o mais recente mesmo quando uma área de trabalho excede esse tamanho. Editar uma fórmula recalcula a própria calculadora e as que dependem dela, inclusive por meio de outros vínculos. Editar uma anotação preserva os totais.

### GitHub Pages

1. Adicione esta pasta a um repositório do GitHub, incluindo `.github/workflows/pages.yml`. O `.gitignore` exclui `node_modules`, `.qa` e `dist`.
2. Envie para a branch `main`.
3. Em **Settings → Pages → Build and deployment → Source**, escolha **GitHub Actions**.
4. Execute **Actions → Deploy Margin to GitHub Pages** ou envie outro commit.

O workflow instala as dependências de teste e Chromium, Firefox e WebKit, executa os testes unitários, gera `dist/` e verifica o site empacotado em um caminho de repositório antes de publicar. Caminhos relativos funcionam em `/` e `/<repositório>/`. A URL aparece no workflow e nas configurações do Pages. Consulte o [guia de workflows do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

Para empacotar e visualizar localmente:

```sh
npm run build
node scripts/serve.mjs --dist --port 4174 --base /margin/
```

Acesse **http://127.0.0.1:4174/margin/**. O conteúdo de `dist/` também funciona em outras hospedagens estáticas.

### Verificação e organização do código

```sh
npm test
npm install
npx playwright install chromium firefox webkit
npm run test:browser
```

Os testes de navegador esperam a prévia local aberta. Para verificar o pacote, execute `npm run build` e `node scripts/test-browsers.mjs --serve-dist`; o comando inicia e encerra seu próprio servidor na porta 4174, sem afetar a 4173. `npm run test:cross-browser` executa os cenários compartilhados entre navegadores; `node scripts/test-browsers.mjs --currency-only` verifica apenas conversões. `MARGIN_TEST_URL` permite usar outra URL.

Os testes cobrem aritmética, precisão, vínculos e ciclos, remapeamento de cópias, formatos numéricos, menus, redimensionamento por mouse e teclado, sobreposição do zoom, temas, tradução, celular/impressão, abas simultâneas, recuperação, cópias grandes e um quadro com 100 calculadoras/2.000 linhas. Conversões usam respostas controladas da API para verificar consultas apenas por clique, falhas/cache, ambas as direções e edições durante consultas. Os navegadores de teste têm armazenamento isolado e não alteram sua área de trabalho normal. Capturas ficam em `.qa/`.

| Arquivos | Função |
| --- | --- |
| `index.html`, `styles.css` | Estrutura, tipografia e layout responsivo |
| `themes.css`, `appearance.js` | Paletas, favicon e aparência antes da primeira pintura |
| `app.mjs` | Estado, edição, menus e integração dos módulos |
| `math.mjs`, `references.mjs`, `mentions.mjs` | Aritmética, dependências e seletor de menções |
| `canvas.mjs`, `columns.mjs`, `card-layout.mjs`, `line-order.mjs` | Movimento, zoom e redimensionamento |
| `dom.mjs` | Reutilização de elementos e ajuste de texto |
| `model.mjs` | Modelo, exemplos e validação |
| `storage.mjs`, `history.mjs`, `backups.mjs` | Gravação coordenada, recuperação, desfazer e cópias JSON |
| `exchange-rates.mjs`, `currency-conversion.mjs` | Validação/cache de cotações e conversão manual |
| `i18n.mjs` | Textos e ajuda em inglês e português brasileiro |
| `icons.mjs`, `assets/` | Ícones locais, fontes e licenças |
| `scripts/`, `tests/`, `.github/workflows/pages.yml` | Prévia, empacotamento, verificação e publicação |

Cores: [Catppuccin](https://github.com/catppuccin/catppuccin) e suas [paletas oficiais](https://github.com/catppuccin/palette). [DM Sans](https://github.com/googlefonts/dm-fonts) e [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) são distribuídas sob a SIL Open Font License; as licenças estão em `assets/fonts/`.
