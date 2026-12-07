# Margin

[English](#english) · [Português (Brasil)](#pt-br)

## English

Margin is a workbench for calculations you want to explain or compare. Each calculator is a movable note with a title, an optional description, an expression and annotation on each line, and a total. Put several on a board and link their totals to try different scenarios.

### Quick start

From the project directory, run the following command with Node.js 20 or later. The preview uses only Node's standard library.

```sh
npm run dev
```

Keep that terminal running and open the [local workbench](http://127.0.0.1:4173/). If PowerShell blocks the npm script, run `node scripts/serve.mjs`. Another port is available with `node scripts/serve.mjs --port 4180`. The server prints the address to open.

On the starter board, **Monthly rhythm** has $1,360 left and **A weekend away** costs $760. **After the trip** links the two and shows $600. Change the hotel line from `3 × 95` to `3 × 105`. The trip now costs $790 and the balance immediately becomes $570.

### Boards and navigation

Create a board from the sidebar. Give it a title and description, then choose **New calculator** for each scenario. The sidebar switches boards and can be collapsed. The board menu includes rename, duplicate, delete, undo, and redo. Calculator menus let you choose one of six accent colors, rename, duplicate, delete, copy the total, adjust the size, or set up currency conversion.

Click or tap the board name in the top bar to hide or show the editable title and description. **New calculator** stays available when the header is collapsed. On mobile, it appears as **+** beside the board’s **⋯** menu in either state. Margin remembers your choice when you reload or resize the window. **Rename board** opens the header and selects the title.

**Freeform** remembers each card's position, size, and the board's zoom and pan. **Tidy up** arranges cards in rows. **Fit all calculators** frames them together. **List** lays them out for reading, and small screens use a single scrollable column. Returning to Freeform restores the saved layout.

On desktop, open **Board options** (⋯) and check **Zoom with the scroll wheel** to swap the first two controls below. Margin remembers the setting for every board in this browser.

| Freeform control | Default action |
| --- | --- |
| Wheel up / down | Scroll vertically. Over a short card, scroll its contents first, then the board at the edge |
| `Ctrl` + wheel, or `⌘` + wheel | Zoom in / out around the pointer, including over a card |
| `Shift` + wheel | Scroll horizontally |
| `−` / `+` in the centered toolbar | Zoom out / in around the center of the board |
| `100%` with the reset icon | Return to the default zoom |
| Drag empty board space, use the hand tool, or hold `Space` and drag | Pan freely |

New boards start at **100%**. Zoom changes by 10 percentage points from **20% to 200%**. List view and small screens use ordinary wheel scrolling.

Drag a card's top edge to move it and its bottom-right corner to resize it. Double-click that corner to fit the contents. **Reset size** restores the default width and automatic height. A shortened card keeps its total visible. Drag the divider between **Expression** and **Annotation** to adjust the columns, or double-click to reset them. The Expression heading stays readable. The divider makes room for typed values and linked names, and long expressions wrap.

### Lines and arithmetic

Margin evaluates the expression in the middle first, then applies the operator on the left to the running total. The calculation starts at zero and proceeds from top to bottom. The annotation belongs to the whole line.

| Operator | Expression | Annotation | Running total |
| --- | --- | --- | ---: |
| `=` | `2 × 180` | Flights for two | 360 |
| `+` | `3 × 95` | Three nights at the hotel | 645 |
| `+` | `160 + 75` | Meals and activities | 880 |
| `−` | `120` | Travel credit | 760 |

- The left operator can set (`=`), add, subtract, multiply, or divide. Expressions support parentheses, powers (`^`), unary signs, scientific notation (`1e3`), and percentages. Both `* / -` and `× ÷ −` work. `150 × 20%` gives `30`.
- Choose **Add a line**, or press `Enter` in a line to advance and create one at the end. `Shift + Enter` inserts a line immediately below the current one.
- At the bottom of a line’s **⋯** menu, **Top** and **Bottom** move it to the first or last position. **Up** and **Down** move it one place. The operator, expression, links, annotation, and inclusion setting move with the line. Undo reverses the move in one step.
- Use **Exclude from total** to try a scenario with a line switched off. It stays editable and visibly crossed out. **Include in total** brings it back. **Delete line** removes it. Blank and excluded lines contribute nothing. Invalid active expressions, division by zero, and broken links identify the affected line and withhold the total until corrected.

### Number formats and linked totals

**Numbers** selects the input and display convention separately for each board. With **Period decimals**, a value looks like `1,234.56`. With **Comma decimals**, it looks like `1.234,56`. Pasting `1234567.50` into an expression produces `1,234,567.50` or `1.234.567,50`. Ambiguous input such as `1.234` follows the board setting. Trailing zeros, fractional digits, and exponents survive a numeric paste. Formulas and annotations can be pasted as written.

Switching formats converts recognized numbers, including those in unfinished formulas. If a mixed expression has unrecognized separators, Margin keeps the original text and pauses its total and any linked totals. Edit the expression or choose **Use as written** to calculate it with the new separators. A single number that only fits the new format is accepted directly. Undo restores the previous format and expressions together. New boards use the current interface language's convention. Older boards without a saved format use period decimals.

The total can display a plain number or USD, BRL, CNY, EUR, GBP, or JPY. Calculations use JavaScript floating-point precision. Ordinary numbers display up to six decimal places, with scientific notation for very small or large values. Currencies display two decimals, except JPY, which displays whole yen. On a phone, swipe across a total that is wider than the card to read every digit. **Copy total** copies the full numeric value as plain text. When a decimal could be mistaken for a thousands group on another board, Margin adds a trailing zero. For example, `1.234` copies as `1.2340` and pastes as `1,2340` on a comma-decimal board. The copy confirmation appears centered just above the canvas controls. On mobile and in List view, it appears at the bottom center of the screen.

Type `@` in an expression and select another calculator on the same board. **Link total** starts a mention on the last line. For example, `@[Monthly rhythm] - @[A weekend away]` calculates the remaining budget. Each mention displays the current name of its source. Numbered labels distinguish calculators with the same title, so copying an expression to another line on the board keeps its links. A missing source, a circular link, or an error in the source appears on the dependent line. Undo can recover a deleted source.

Duplicating a calculator preserves its links to the existing sources. Duplicating or importing a whole board connects its copies to one another. Linked totals use full precision in the source's unit. Use the conversion panel for a separate exchange-rate calculation.

### Converting reais, US dollars, and Chinese yuan

1. Choose **Convert** beside the currency selector, or **Convert currency** in the calculator menu.
2. Choose a direction between Brazilian reais (R$), US dollars (US$), and Chinese yuan (CN¥). For example, **R$ → CN¥** treats the total as reais and shows the result in yuan.
3. Click **Convert** inside the panel to request the latest quote and convert the current total. Click it again after changing an amount, changing a linked total, or reloading the page.

Margin uses the midpoint of the bid and ask for the selected pair. Both directions use the same quote. The panel shows the rate and its timestamp in Brasília time and labels quotes from earlier days. If the request fails, Margin can use a saved quote for that pair and shows a warning. The estimate excludes fees and taxes. The request sends only the currency pair. [AwesomeAPI exchange-rate documentation](https://docs.awesomeapi.com.br/api-de-moedas)

### Keyboard, appearance, and help

| Shortcut | Action |
| --- | --- |
| `N` | Create a calculator |
| `V` / `H` / `F` | Select, pan, or fit all calculators |
| `Ctrl + D` / `Delete` | Duplicate or delete the selected calculator |
| `Ctrl + Z` / `Ctrl + Shift + Z` or `Ctrl + Y` | Undo / redo |
| Arrow keys on a card's move or resize handle | Move or resize the card. Hold `Shift` for larger steps |
| `Enter` on the resize handle | Fit the card to its contents |
| `←` / `→` on the column divider | Resize the columns. Hold `Shift` for larger steps, or use `Home` / `End` for the limits |
| `Enter` on a line’s **⋯** button | Open the line menu. Focus a move command and press `Enter` to reorder |
| `↑` / `↓`, then `Enter` or `Tab` in the mention picker | Choose a linked calculator |
| `Esc` / `?` | Close a menu or cancel a drag / open help |

Use `⌘` for Ctrl shortcuts on macOS. Letter shortcuts work outside text fields. In a text field, the browser handles text undo. **Help** in the sidebar opens a guide with expandable topics and a legend for the save icons.

Choose English or Brazilian Portuguese in the top bar. Existing titles, notes, formulas, and board number formats stay as entered. The four themes are Catppuccin Latte, Frappé (default), Macchiato, and Mocha. The favicon and browser theme color follow the selection. [Catppuccin palettes](https://catppuccin.com/palette/)

### Saving, backups, and privacy

Margin saves to this browser's `localStorage` for the site's origin. Each tab remembers its open board in `sessionStorage`. The top-bar icon changes between a clock while saving, a check when saved, and a warning when action is needed. Its animation respects reduced motion. Clearing site data removes the local copy. A JSON export lets you move the workspace to another browser or device.

| Export menu action | What it does |
| --- | --- |
| **Export workspace** | Downloads all boards, cards, rows, annotations, links, and layouts in a dated JSON file |
| **Import a workspace** | Adds the backup's boards to the current workspace with fresh IDs and remapped links |
| **Restore a backup** | Previews the contents and offers a download of the current workspace before replacing it. A successful restore supports undo |
| **Print this board** | Opens a print layout of the active board with complete card contents |

Appearance preferences and cached exchange rates are stored separately. Backup files contain the conversion direction. Converted results last for the page session. Keep personal exports in `backups/` or `private/` when working inside the repository. Dated Margin exports, loose root JSON files other than npm metadata, local environment files, dependencies, and generated output are covered by the repository's [ignore rules](.gitignore).

Tabs coordinate saves with Web Locks. Edits to different boards merge automatically. Undo and redo in your tab preserve changes saved to other boards. If two tabs edit the same board, **Review** offers to download the local version, load the saved one, or keep both as separate boards. Margin also tries to keep a recovery copy of pending edits when a tab is hidden or closed. If storage is unavailable or full, export the current session to keep your work.

A workspace holds up to **50 boards**, **200 calculators per board**, and **200 lines per calculator**. Titles allow 100 characters and descriptions and annotations allow 300. Expressions allow 1,000 characters plus the display names inside calculator links, so renaming a source can expand an existing formula. Undo history keeps up to 60 previous states within an 8 MiB budget, retaining the latest snapshot even for a larger workspace.

### Development and GitHub Pages

Margin ships as static HTML, CSS, and native JavaScript modules. Fonts and icons are served locally. Running the preview, building, and running unit tests require Node.js 20 or later. Playwright is the development dependency for browser testing.

```sh
npm test
npm ci
npx playwright install chromium firefox webkit
npm run build
node scripts/test-browsers.mjs --serve-dist
```

The final command starts its own server at `http://127.0.0.1:4174/margin/`, tests the packaged site on a repository subpath, and stops it. Browser tests use isolated workspaces and controlled exchange-rate responses. They cover calculations and links, mouse/touch/keyboard interaction, themes and languages, storage failures, multiple tabs, backups, and mobile and print layouts.

- Against a running development preview, use `npm run test:browser` for the full suite or `npm run test:cross-browser` for the shared scenarios. `MARGIN_TEST_URL` selects another preview address. `node scripts/test-browsers.mjs --currency-only` runs conversion scenarios.
- To inspect the production build yourself, run `npm run build` followed by `node scripts/serve.mjs --dist --port 4174 --base /margin/`. Open the [packaged preview](http://127.0.0.1:4174/margin/).
- For GitHub Pages, choose **GitHub Actions** as the source under **Settings → Pages**. Push to `main` or run **Deploy Margin to GitHub Pages** manually. The workflow runs unit tests, builds `dist/`, verifies that package in Chromium, Firefox, and WebKit, and publishes it. The deployment job reports the site's URL. [Project workflow](.github/workflows/pages.yml) · [GitHub Pages source settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

| Source | Responsibility |
| --- | --- |
| `index.html`, `styles.css`, `themes.css`, `appearance.js` | App shell, responsive and print layouts, palettes and startup appearance |
| `app.mjs`, `dom.mjs`, `menu-options.mjs`, `icons.mjs`, `i18n.mjs` | Editing, rendering, menus, icons, interface languages and help |
| `model.mjs`, `math.mjs`, `references.mjs`, `mentions.mjs` | Workspace schema and validation, expression parser, dependency tracking and mention picker |
| `canvas.mjs`, `columns.mjs`, `card-layout.mjs` | Board navigation, card sizing, and column widths |
| `storage.mjs`, `history.mjs`, `backups.mjs` | Coordinated saves, recovery, undo/redo, and JSON import/export |
| `exchange-rates.mjs`, `currency-conversion.mjs` | Quote validation, caching, and per-card conversion |
| `scripts/`, `tests/`, `.github/workflows/` | Preview server, static build, font maintenance, tests and deployment |

DM Sans and JetBrains Mono are bundled under the SIL Open Font License. [DM Sans license](assets/fonts/DM-Sans-OFL.txt) · [JetBrains Mono license](assets/fonts/JetBrains-Mono-OFL.txt)

---

<a id="pt-br"></a>

## Português (Brasil)

O Margin é uma bancada para fazer contas, registrar o que cada valor representa e comparar cenários. Cada calculadora funciona como uma nota móvel com título, descrição opcional, expressão e anotação em cada linha e um total. Você pode reunir várias calculadoras em um quadro e vincular os totais.

### Primeiros passos

Na pasta do projeto, execute o comando abaixo com o Node.js 20 ou superior. O servidor de prévia usa apenas a biblioteca padrão do Node.

```sh
npm run dev
```

Mantenha o terminal aberto e acesse a [bancada local](http://127.0.0.1:4173/). Se o PowerShell bloquear o script do npm, execute `node scripts/serve.mjs`. Para usar outra porta, execute `node scripts/serve.mjs --port 4180`. O endereço aparece no terminal.

No quadro de exemplo em português, **Ritmo do mês** tem um saldo de US$ 1.360 e **Um fim de semana fora** custa US$ 760. **Depois da viagem** usa esses dois totais e mostra que sobram US$ 600. Altere a linha das diárias de `3 × 95` para `3 × 105`. O custo da viagem passa a US$ 790 e o saldo cai para US$ 570.

### Quadros e navegação

Crie um quadro pela barra lateral. Dê um título e uma descrição a ele e escolha **Nova calculadora** para cada cenário. A barra lateral permite alternar entre os quadros e pode ser recolhida. No menu do quadro, você pode renomear, duplicar, excluir, desfazer e refazer alterações. Já o menu da calculadora permite escolher entre seis cores de destaque, renomear, duplicar, excluir, copiar o total, ajustar o tamanho e configurar a conversão de moedas.

Clique ou toque no nome do quadro na barra superior para ocultar ou mostrar o título e a descrição. O botão **Nova calculadora** continua disponível quando o cabeçalho está recolhido. No celular, ele aparece como **+** ao lado do menu **⋯** do quadro, com o cabeçalho aberto ou recolhido. O Margin mantém sua escolha ao recarregar a página ou redimensionar a janela. A opção **Renomear quadro** abre o cabeçalho e seleciona o título.

A visualização **Livre** guarda a posição e o tamanho das calculadoras, o nível de zoom e a posição do quadro na tela. **Organizar** distribui as calculadoras em fileiras. **Enquadrar todas as calculadoras** ajusta a visualização para que apareçam juntas. A opção **Lista** facilita a leitura. Em telas pequenas, as calculadoras aparecem em uma única coluna com rolagem. Ao voltar à visualização livre, você recupera a disposição salva.

No computador, abra **Opções do quadro** (⋯) e marque **Zoom com a roda do mouse** para inverter os dois primeiros controles da tabela. O Margin guarda essa preferência para todos os quadros neste navegador.

| Controle na visualização livre | Ação padrão |
| --- | --- |
| Roda do mouse para cima / para baixo | Rola na vertical. Dentro de uma calculadora de altura reduzida, rola primeiro o conteúdo e, ao chegar à borda, o quadro |
| `Ctrl` + roda do mouse ou `⌘` + roda do mouse | Aumenta / diminui o zoom no ponto do cursor, inclusive sobre uma calculadora |
| `Shift` + roda do mouse | Rola na horizontal |
| `−` / `+` na barra central | Diminui / aumenta o zoom a partir do centro do quadro |
| `100%` com o ícone de restaurar | Volta ao zoom padrão |
| Arrastar uma área vazia, usar a ferramenta de mão ou segurar `Espaço` e arrastar | Desloca o quadro em qualquer direção |

Um quadro novo começa em **100%**. O zoom varia de **20% a 200%**, em passos de 10 pontos percentuais. Na visualização em lista e em telas pequenas, a roda do mouse mantém a rolagem habitual.

Arraste a borda superior da calculadora para movê-la e o canto inferior direito para redimensioná-la. Clique duas vezes nesse canto para ajustar o tamanho ao conteúdo. **Restaurar tamanho** recupera a largura padrão e a altura automática. Se você reduzir a altura, o total continua visível. Arraste a divisória entre **Expressão** e **Anotação** para ajustar as colunas, ou clique duas vezes para restaurar a proporção. O título da coluna Expressão continua legível. A divisória reserva espaço para os valores e nomes vinculados, e as expressões longas se distribuem em várias linhas.

### Linhas e operações

O Margin calcula primeiro a expressão do meio e depois aplica a operação da esquerda ao total acumulado. O cálculo começa em zero e segue de cima para baixo. A anotação acompanha a linha inteira.

| Operação | Expressão | Anotação | Total acumulado |
| --- | --- | --- | ---: |
| `=` | `2 × 180` | Passagens para duas pessoas | 360 |
| `+` | `3 × 95` | Três diárias de hotel | 645 |
| `+` | `160 + 75` | Alimentação e passeios | 880 |
| `−` | `120` | Crédito de viagem | 760 |

- A operação à esquerda pode definir (`=`), somar, subtrair, multiplicar ou dividir o total. A expressão aceita parênteses, potências (`^`), sinais positivo e negativo, notação científica (`1e3`) e porcentagens. Tanto `* / -` quanto `× ÷ −` funcionam. `150 × 20%` resulta em `30`.
- Escolha **Adicionar linha** ou pressione `Enter` em uma linha para avançar. Na última linha, a tecla cria uma nova. `Shift + Enter` insere uma linha logo abaixo da atual.
- No fim do menu **⋯** da linha, **Início** e **Fim** levam a linha à primeira ou à última posição. **Subir** e **Descer** movem a linha uma posição. A operação, a expressão, os vínculos, a anotação e a escolha de incluir ou desconsiderar a linha acompanham a mudança. A opção **Desfazer** reverte o movimento em uma etapa.
- Escolha **Desconsiderar no total** para experimentar um cenário sem aquela linha. Ela fica riscada e continua editável. **Incluir no total** volta a usá-la. **Excluir linha** a remove. Linhas vazias ou desconsideradas não entram na soma nem nas demais operações. Uma expressão ativa inválida, uma divisão por zero ou um vínculo quebrado sinaliza a linha que precisa de correção e suspende a exibição do total.

### Formatos numéricos e totais vinculados

O controle **Entrada** define como digitar e exibir números em cada quadro. Em **Decimais com ponto**, use `1,234.56`. Em **Decimais com vírgula**, use `1.234,56`. Ao colar `1234567,50` em uma expressão, o valor aparece como `1,234,567.50` ou `1.234.567,50`. Em casos ambíguos, como `1.234`, vale a convenção do quadro. As casas decimais, os zeros finais e os expoentes são preservados ao colar um número. Fórmulas e anotações podem ser coladas como foram escritas.

Ao trocar o formato, o Margin converte os números reconhecidos, inclusive em fórmulas incompletas. Se uma expressão combinar números com separadores que precisam de revisão, o texto original é preservado, e o total e os totais vinculados ficam pendentes. Edite a expressão ou escolha **Usar como está** para calculá-la com os novos separadores. Um número isolado que só faz sentido no novo formato é aceito diretamente. Desfazer recupera o formato e as expressões anteriores. Quadros novos seguem a convenção do idioma atual da interface. Quadros antigos sem formato salvo usam o ponto decimal.

O total pode aparecer como número simples ou em USD, BRL, CNY, EUR, GBP ou JPY. Os cálculos usam a precisão de ponto flutuante do JavaScript. Números comuns aparecem com até seis casas decimais, e valores muito pequenos ou muito grandes usam notação científica. As moedas aparecem com duas casas decimais, exceto o iene, exibido em valores inteiros. No celular, se o total for mais largo que o cartão, deslize o dedo horizontalmente sobre o valor para ler todos os dígitos. **Copiar total** copia o valor numérico completo como texto simples. Quando o separador decimal pode ser interpretado como separador de milhares em outro quadro, o Margin acrescenta um zero no final. Por exemplo, ao copiar `1,234`, você obtém `1,2340`. Ao colar esse valor em um quadro que usa ponto decimal, ele aparece como `1.2340`. A confirmação de cópia aparece centralizada logo acima dos controles do quadro. No celular e na visualização em lista, ela fica centralizada na parte inferior da tela.

Digite `@` em uma expressão e escolha outra calculadora do mesmo quadro. **Vincular total** inicia uma menção na última linha. Por exemplo, `@[Ritmo do mês] - @[Um fim de semana fora]` calcula o saldo após a viagem. Cada menção exibe o nome atual da calculadora de origem. Números diferenciam calculadoras com o mesmo título, de modo que os vínculos são preservados ao copiar a expressão para outra linha do mesmo quadro. Se a origem for excluída, contiver um erro ou fizer parte de uma referência circular, a linha dependente exibirá um aviso. Desfazer pode recuperar uma origem excluída.

Duplicar uma calculadora preserva os vínculos com as origens existentes. Ao duplicar ou importar um quadro inteiro, as novas calculadoras ficam vinculadas entre si. Os vínculos usam o valor com a precisão do cálculo e na unidade de origem. Para calcular o câmbio separadamente, use o painel de conversão.

### Conversão entre reais, dólares americanos e yuans chineses

1. Escolha **Converter** ao lado do seletor de moeda ou **Converter moeda** no menu da calculadora.
2. Escolha a direção da conversão entre reais (R$), dólares americanos (US$) e yuans chineses (CN¥). Por exemplo, **R$ → CN¥** usa o total em reais e mostra o resultado em yuans.
3. Clique em **Converter** dentro do painel para consultar a cotação mais recente e converter o total atual. Clique novamente depois de alterar um valor ou total vinculado, ou de recarregar a página.

O Margin usa a média entre os preços de compra e venda do par escolhido. A mesma cotação vale para as duas direções. O painel mostra a taxa, a data e a hora da cotação no fuso de Brasília e identifica cotações de dias anteriores. Se a consulta falhar, o Margin pode usar uma cotação salva para aquele par e exibe um aviso. A estimativa não inclui tarifas nem impostos. A consulta envia apenas o par de moedas. [Documentação da API de cotações da AwesomeAPI](https://docs.awesomeapi.com.br/api-de-moedas)

### Teclado, aparência e ajuda

| Atalho | Ação |
| --- | --- |
| `N` | Criar uma calculadora |
| `V` / `H` / `F` | Selecionar, deslocar o quadro ou enquadrar todas as calculadoras |
| `Ctrl + D` / `Delete` | Duplicar ou excluir a calculadora selecionada |
| `Ctrl + Z` / `Ctrl + Shift + Z` ou `Ctrl + Y` | Desfazer / refazer |
| Setas na alça de mover ou redimensionar a calculadora | Mover ou redimensionar. Segure `Shift` para passos maiores |
| `Enter` na alça de redimensionamento | Ajustar a calculadora ao conteúdo |
| `←` / `→` na divisória das colunas | Ajustar a largura. Segure `Shift` para passos maiores ou use `Home` / `End` para alcançar os limites |
| `Enter` com o foco no botão **⋯** da linha | Abrir o menu da linha. Selecione a posição desejada e pressione `Enter` para mover a linha |
| `↑` / `↓` e depois `Enter` ou `Tab` nas sugestões de menção | Escolher a calculadora a vincular |
| `Esc` / `?` | Fechar um menu ou cancelar um arraste / abrir a ajuda |

No macOS, use `⌘` nos atalhos com Ctrl. Os atalhos de letras funcionam fora dos campos de texto. Durante a digitação, o navegador controla o histórico de edição do campo. **Ajuda**, na barra lateral, abre um guia por assunto e explica os ícones de salvamento.

O idioma da interface pode ser inglês ou português brasileiro. Títulos, anotações, fórmulas e formatos numéricos já definidos permanecem como você os deixou. Os temas são Catppuccin Latte, Frappé (padrão), Macchiato e Mocha. O ícone da aba e a cor usada pelo navegador acompanham o tema. [Paletas do Catppuccin](https://catppuccin.com/palette/)

### Salvamento, cópias de segurança e privacidade

O Margin salva a área de trabalho no `localStorage` deste navegador, associado à origem do site. Cada aba lembra o quadro aberto por meio do `sessionStorage`. Na barra superior, o relógio indica que há um salvamento em andamento, a marca de verificação confirma que os dados foram salvos e o alerta indica que algo precisa de atenção. A animação respeita a preferência por movimento reduzido. Limpar os dados do site apaga a cópia local. Um arquivo JSON permite transferir a área de trabalho para outro navegador ou dispositivo.

| Opção do menu Exportar | O que faz |
| --- | --- |
| **Exportar área de trabalho** | Baixa um JSON com a data no nome e todos os quadros, calculadoras, linhas, anotações, vínculos e posições |
| **Importar uma área de trabalho** | Acrescenta os quadros da cópia à área atual, atribui novos identificadores e ajusta os vínculos entre as calculadoras |
| **Restaurar uma cópia** | Mostra o conteúdo da cópia e permite baixar a versão atual antes da substituição. A restauração pode ser desfeita |
| **Imprimir este quadro** | Abre a visualização de impressão do quadro atual com o conteúdo completo das calculadoras |

As preferências de aparência e as cotações em cache ficam armazenadas separadamente. A cópia de segurança guarda a direção da conversão. Os resultados convertidos duram apenas a sessão da página. Dentro do repositório, guarde arquivos pessoais em `backups/` ou `private/`. As regras cobrem exportações do Margin com data no nome, arquivos JSON avulsos na raiz, exceto os metadados do npm, arquivos locais de ambiente, dependências e saídas geradas. [Regras do .gitignore](.gitignore)

Abas abertas na mesma origem coordenam as gravações pela API Web Locks. Alterações feitas em quadros diferentes são combinadas automaticamente. Ao desfazer ou refazer uma edição na sua aba, as alterações salvas nos outros quadros são preservadas. Se duas abas editarem o mesmo quadro, **Revisar** permite baixar a versão local, carregar a versão salva ou manter as duas em quadros separados. O Margin também tenta guardar uma cópia de recuperação das alterações pendentes ao ocultar ou fechar uma aba. Se o armazenamento estiver indisponível ou cheio, exporte a sessão atual para guardar seu trabalho.

Cada área de trabalho comporta até **50 quadros**, **200 calculadoras por quadro** e **200 linhas por calculadora**. Títulos aceitam 100 caracteres, e descrições e anotações aceitam 300. Expressões aceitam 1.000 caracteres, além dos nomes exibidos nos vínculos. Assim, uma fórmula pode crescer quando você renomeia a calculadora de origem. O histórico permite desfazer até 60 estados anteriores dentro de um limite de 8 MiB. A cópia mais recente é preservada mesmo se a área de trabalho exceder esse tamanho.

### Desenvolvimento e GitHub Pages

O Margin usa HTML e CSS estáticos e módulos nativos de JavaScript. As fontes e os ícones acompanham o site. Para iniciar a prévia, gerar o pacote ou executar os testes unitários, use o Node.js 20 ou superior. O Playwright é a dependência de desenvolvimento usada nos testes de navegador.

```sh
npm test
npm ci
npx playwright install chromium firefox webkit
npm run build
node scripts/test-browsers.mjs --serve-dist
```

O último comando inicia um servidor em `http://127.0.0.1:4174/margin/`, verifica o site empacotado no caminho de um repositório e encerra o servidor. Os testes de navegador usam áreas de trabalho isoladas e respostas controladas da API de câmbio. Eles cobrem cálculos e vínculos, interações por mouse, toque e teclado, temas e idiomas, falhas de armazenamento, múltiplas abas, cópias de segurança e os layouts para celular e impressão.

- Com a prévia de desenvolvimento em execução, use `npm run test:browser` para a suíte completa ou `npm run test:cross-browser` para os cenários comuns aos três navegadores. A variável `MARGIN_TEST_URL` permite escolher outro endereço. `node scripts/test-browsers.mjs --currency-only` executa os cenários de conversão.
- Para examinar o pacote de produção, execute `npm run build` e depois `node scripts/serve.mjs --dist --port 4174 --base /margin/`. Acesse a [prévia do pacote](http://127.0.0.1:4174/margin/).
- No GitHub Pages, selecione **GitHub Actions** como fonte em **Settings → Pages**. Envie um commit para `main` ou execute **Deploy Margin to GitHub Pages** manualmente. O fluxo executa os testes unitários, gera `dist/`, verifica o pacote no Chromium, Firefox e WebKit e publica o site. O endereço aparece na etapa de implantação. [Fluxo de publicação do projeto](.github/workflows/pages.yml) · [Configuração da fonte do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

| Arquivos | Função |
| --- | --- |
| `index.html`, `styles.css`, `themes.css`, `appearance.js` | Estrutura da interface, layouts responsivos e de impressão, paletas e aparência inicial |
| `app.mjs`, `dom.mjs`, `menu-options.mjs`, `icons.mjs`, `i18n.mjs` | Edição, exibição de elementos, menus, ícones, idiomas e ajuda |
| `model.mjs`, `math.mjs`, `references.mjs`, `mentions.mjs` | Estrutura e validação dos dados, interpretação de expressões, dependências e sugestões de menções |
| `canvas.mjs`, `columns.mjs`, `card-layout.mjs` | Navegação no quadro, tamanho das calculadoras e largura das colunas |
| `storage.mjs`, `history.mjs`, `backups.mjs` | Gravações coordenadas, recuperação, histórico de alterações e importação e exportação em JSON |
| `exchange-rates.mjs`, `currency-conversion.mjs` | Validação e armazenamento de cotações e conversão por calculadora |
| `scripts/`, `tests/`, `.github/workflows/` | Servidor de prévia, geração do site estático, manutenção de fontes, testes e publicação |

As fontes DM Sans e JetBrains Mono são distribuídas sob a SIL Open Font License. [Licença da DM Sans](assets/fonts/DM-Sans-OFL.txt) · [Licença da JetBrains Mono](assets/fonts/JetBrains-Mono-OFL.txt)
