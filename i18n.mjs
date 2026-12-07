import { icon } from './icons.mjs';

export const LANGUAGES = [
  { id: 'en', name: 'English', short: 'EN', locale: 'en-US' },
  { id: 'pt-BR', name: 'Português (Brasil)', short: 'PT-BR', locale: 'pt-BR' }
];
let language = globalThis.document?.documentElement.lang === 'pt-BR' ? 'pt-BR' : 'en';
const english = {
  'page.description': 'A little space to work things out. Arrange annotated calculators, explore your what-ifs, and give every number a little context.',
  'empty.description': 'A budget, a big plan, a back-of-the-envelope thought.<br />Give it a little space of its own.'
};
const portuguese = {
  'page.description': 'Um espaço para fazer as contas. Organize calculadoras com anotações, explore cenários e dê contexto a cada número.',
  'Options for line {number}': 'Opções da linha {number}',
  'Line options': 'Opções da linha',
  'Exclude from total': 'Desconsiderar no total',
  'Include in total': 'Incluir no total',
  'Excluded from total': 'Linha desconsiderada no total',
  'Line excluded from the total.': 'A linha deixou de contar no total.',
  'Line included in the total.': 'A linha voltou a contar no total.',
  'Reorder line': 'Reordenar linha',
  'Top': 'Início',
  'Up': 'Subir',
  'Down': 'Descer',
  'Bottom': 'Fim',
  'Move line to top': 'Mover linha para o início',
  'Move line up': 'Mover linha para cima',
  'Move line down': 'Mover linha para baixo',
  'Move line to bottom': 'Mover linha para o fim',
  'Line moved to position {number} of {count}.': 'Linha movida para a posição {number} de {count}.',
  'Drag to resize or double-click to fit content': 'Arraste para redimensionar ou clique duas vezes para ajustar ao conteúdo',
  'Fit to content': 'Ajustar ao conteúdo',
  'Saved': 'Salvo',
  'Needs attention': 'Requer atenção',
  'Your latest changes are saved in this browser.': 'Suas últimas alterações estão salvas neste navegador.',
  'Margin is saving your changes.': 'O Margin está salvando suas alterações.',
  'Check the warning in the toolbar. Export a backup if saving fails, or choose Review if another tab has edits.': 'Confira o aviso na barra superior. Se houver uma falha ao salvar, exporte uma cópia de segurança. Se houver alterações em outra aba, escolha Revisar.',
  'Set': 'Definir',
  'Add': 'Somar',
  'Subtract': 'Subtrair',
  'Multiply': 'Multiplicar',
  'Divide': 'Dividir',
  'Convert': 'Converter',
  'Conversion options': 'Opções de conversão',
  'Choose a direction, then click Convert below the total.': 'Escolha a direção e clique em Converter abaixo do total.',
  'Click Convert to check the latest rate.': 'Clique em Converter para consultar a cotação mais recente.',
  'Total changed. Click Convert to update.': 'O total mudou. Clique em Converter para atualizar.',
  'Fix the expression before converting.': 'Corrija a expressão antes de converter.',
  'Could not load the rate. Click Convert to retry.': 'Não foi possível consultar a cotação. Clique em Converter para tentar novamente.',
  'Plain number': 'Número sem moeda',
  'US dollar': 'Dólar americano',
  'Brazilian real': 'Real brasileiro',
  'Chinese yuan': 'Yuan chinês',
  'Euro': 'Euro',
  'Pound sterling': 'Libra esterlina',
  'Japanese yen': 'Iene japonês',
  'Line operation': 'Operação da linha',
  'Resize expression and annotation columns': 'Redimensionar colunas de expressão e anotação',
  'Drag to resize columns · double-click to reset': 'Arraste para redimensionar as colunas · clique duas vezes para restaurar',
  'Link total': 'Vincular total',
  'Link a calculator total': 'Vincular o total de uma calculadora',
  'Type @ in an expression to link a total': 'Digite @ em uma expressão para vincular um total',
  'No other calculators match.': 'Nenhuma calculadora corresponde à busca.',
  'Circular calculator reference.': 'Referência circular entre calculadoras.',
  'Choose a calculator from the @ suggestions.': 'Digite @ e escolha uma das calculadoras sugeridas.',
  'Linked calculator is missing.': 'A calculadora vinculada não foi encontrada.',
  'Linked calculator has an error.': 'A calculadora vinculada contém um erro.',
  'Review the number separators, then edit the expression or use it as written.': 'Confira os separadores numéricos. Edite a expressão ou confirme que quer usá-la como está.',
  'Use as written': 'Usar como está',
  'Number format changed. Numbers already in the new format were kept as typed.': 'Formato alterado. Os números que já estavam no novo formato foram mantidos como você os digitou.',
  'Number format changed. Unrecognized numbers were kept as typed; review the highlighted lines.': 'Formato alterado. Os números não reconhecidos foram mantidos como você os digitou. Revise as linhas destacadas.',
  'Convert currency': 'Converter moeda',
  'Convert currency · BRL / USD / CNY': 'Converter moeda · BRL / USD / CNY',
  'Currency conversion': 'Conversão de moedas',
  'Refresh exchange rate': 'Atualizar cotação',
  'Remove conversion': 'Remover conversão',
  'Converted total': 'Total convertido',
  'Copy converted total': 'Copiar total convertido',
  'Amount too large': 'Valor muito alto',
  'Market midpoint · fees and taxes not included': 'Média entre compra e venda · sem tarifas e impostos',
  'Quote: {date}': 'Cotação: {date}',
  'Times in Brasília. Last checked: {date}': 'Horário de Brasília. Última consulta: {date}',
  'Checking the latest rate…': 'Consultando a cotação mais recente…',
  'Saved rate · could not refresh.': 'Cotação salva · não foi possível atualizar.',
  'Could not load the rate. Try refreshing.': 'Não foi possível consultar a cotação. Tente atualizar.',
  'Saved rate · awaiting a fresh check.': 'Cotação salva · aguardando uma nova consulta.',
  'Latest available quote; no quote for today yet.': 'Esta é a última cotação disponível. Ainda não há cotação de hoje.',
  'Choose the currency of your total. The converted amount appears below it.': 'Escolha a moeda do seu total. O valor convertido aparece logo abaixo.',
  'Uses the latest available market midpoint. Fees and taxes are not included.': 'Usa a média entre as cotações de compra e venda mais recentes, sem tarifas nem impostos.',
  'Numbers: {example}': 'Entrada: {example}',
  'Number input format': 'Formato de entrada dos números',
  'Input: comma decimals, period thousands': 'Entrada: vírgula para decimais e ponto para milhares',
  'Input: period decimals, comma thousands': 'Entrada: ponto para decimais e vírgula para milhares',
  'Period decimals': 'Decimais com ponto',
  'Comma decimals': 'Decimais com vírgula',
  'Existing expressions are converted without changing their values.': 'As expressões existentes são convertidas sem alterar seus valores.',
  'Number format changed. Your calculation values are unchanged.': 'Formato alterado. Os valores das suas contas foram preservados.',
  'Finish or correct incomplete expressions before changing the input format.': 'Conclua ou corrija as expressões antes de alterar o formato de entrada.',
  'Use a comma for decimals and periods for thousands: 1.500,25.': 'Use vírgula para decimais e ponto para milhares: 1.500,25.',
  'Use a period for decimals and commas for thousands: 1,500.25.': 'Use ponto para decimais e vírgula para milhares: 1,500.25.',
  'Full-precision total: {total}': 'Total com precisão completa: {total}',
  'Changes in another tab · review': 'Alterações em outra aba · revisar',
  'Another tab saved changes. Your edits are safe here; review both versions.': 'Outra aba salvou alterações. Suas edições continuam aqui. Revise as duas versões.',
  'A recovery copy of unsaved work is available.': 'Há uma cópia de recuperação com alterações que ainda não foram salvas.',
  'Review': 'Revisar',
  'Changes in another tab': 'Alterações em outra aba',
  'Your edits have not replaced the version saved in another tab. Keep both as separate boards, or load the saved version and discard these local edits.': 'Suas edições não substituíram a versão salva em outra aba. Mantenha ambas em quadros separados ou carregue a versão salva e descarte estas edições locais.',
  'Download this version': 'Baixar esta versão',
  'Load saved version': 'Carregar versão salva',
  'Keep both versions': 'Manter as duas versões',
  'Both versions are saved as separate boards.': 'As duas versões foram salvas em quadros separados.',
  'Loaded the saved workspace.': 'A versão salva da área de trabalho foi carregada.',
  'There is not enough room to keep both versions. Export this version before loading the saved workspace.': 'Não há espaço para manter as duas versões. Exporte esta versão antes de carregar a área de trabalho salva.',
  'This browser cannot safely save shared workspaces. Export a backup to keep your work.': 'Este navegador não consegue coordenar o salvamento entre abas com segurança. Exporte uma cópia para guardar seu trabalho.',
  'Another tab saved changes. Review them before restoring your backup.': 'Outra aba salvou alterações. Revise-as antes de restaurar sua cópia.',
  'Recover unsaved work': 'Recuperar trabalho não salvo',
  'Restore a workspace': 'Restaurar uma área de trabalho',
  'Restore a backup': 'Restaurar uma cópia',
  'This backup contains {boards} and {calculators}.': 'Esta cópia contém {boards} e {calculators}.',
  '{count} board': '{count} quadro',
  '{count} boards': '{count} quadros',
  'Restoring replaces your current workspace. You can download the current version first, or undo the restore afterward.': 'A restauração substitui a área de trabalho atual. Você pode baixar a versão atual primeiro ou desfazer a restauração depois.',
  'Download current workspace': 'Baixar área de trabalho atual',
  'Restore workspace': 'Restaurar área de trabalho',
  'Workspace restored.': 'Área de trabalho restaurada.',
  'Adding this backup would exceed 50 boards. You can restore it instead.': 'Adicionar esta cópia ultrapassaria o limite de 50 quadros. Você pode restaurar a cópia para substituir a área de trabalho.',
  'Restore': 'Restaurar',
  'Cancel': 'Cancelar',
  'Skip to workspace': 'Ir para a área de trabalho',
  'Margin needs JavaScript to calculate and save your boards. Please enable it in your browser.': 'O Margin precisa de JavaScript para calcular e salvar seus quadros. Ative-o no navegador.',
  'Workspace navigation': 'Navegação da área de trabalho',
  'Margin home': 'Página inicial do Margin',
  'A LITTLE SPACE TO THINK': 'UM ESPAÇO PARA PENSAR',
  'YOUR BOARDS': 'SEUS QUADROS',
  'Your boards': 'Seus quadros',
  'New board': 'Novo quadro',
  'Make room for the what-ifs.': 'Dê espaço às possibilidades.',
  'Big ideas start with little numbers.': 'Grandes ideias começam com pequenos números.',
  'Help': 'Ajuda',
  'Workspace': 'Área de trabalho',
  'Export': 'Exportar',
  'Board details': 'Detalhes do quadro',
  'Collapse board details': 'Recolher detalhes do quadro',
  'Expand board details': 'Expandir detalhes do quadro',
  'Board title': 'Título do quadro',
  'Board description': 'Descrição do quadro',
  'Give this board a little context…': 'Descreva este quadro…',
  'Arrange calculators neatly': 'Organizar as calculadoras',
  'Tidy up': 'Organizar',
  'New calculator': 'Nova calculadora',
  'A home for every what-if': 'Um lugar para cada possibilidade',
  'Board view': 'Visualização do quadro',
  'Freeform view': 'Visualização livre',
  'List view': 'Visualização em lista',
  'Freeform': 'Livre',
  'List': 'Lista',
  'Board options': 'Opções do quadro',
  'Zoom with the scroll wheel': 'Zoom com a roda do mouse',
  'Hold Ctrl or ⌘ to zoom in Freeform.': 'Na visualização livre, segure Ctrl ou ⌘ para ajustar o zoom.',
  'Hold Ctrl or ⌘ to scroll vertically in Freeform.': 'Na visualização livre, segure Ctrl ou ⌘ para rolar na vertical.',
  'Calculator workspace': 'Área das calculadoras',
  'Every idea starts somewhere.': 'Toda ideia tem um começo.',
  'Your first calculator': 'Sua primeira calculadora',
  'Canvas controls': 'Controles da área de trabalho',
  'Select and move cards (V)': 'Selecionar e mover calculadoras (V)',
  'Select tool': 'Ferramenta de seleção',
  'Pan canvas (H or hold Space)': 'Deslocar a área de trabalho (pressione H ou mantenha a barra de espaço pressionada)',
  'Pan tool': 'Ferramenta de deslocamento',
  'Zoom out': 'Diminuir zoom',
  'Zoom in': 'Aumentar zoom',
  'Reset to 100%': 'Voltar a 100%',
  'Reset zoom to 100%': 'Restaurar o zoom para 100%',
  'Fit all calculators (F)': 'Enquadrar todas as calculadoras (F)',
  'Fit all calculators': 'Enquadrar todas as calculadoras',
  'empty.description': 'Um orçamento, um grande plano, uma conta de cabeça.<br />Dê um espaço só para essa ideia.',
  'Options': 'Opções',
  'Language': 'Idioma',
  'Language: {name}': 'Idioma: {name}',
  'Change language': 'Alterar idioma',
  'Interface language': 'Idioma da interface',
  'Change theme: Catppuccin {name}': 'Alterar tema: Catppuccin {name}',
  'Change theme · Catppuccin {name}': 'Alterar tema · Catppuccin {name}',
  'Theme changed to Catppuccin {name}.': 'Tema alterado para Catppuccin {name}.',
  'Catppuccin · your flavor': 'Catppuccin · seu estilo',
  'Color theme': 'Tema de cores',
  'Light & airy': 'Claro e leve',
  'Soft & muted': 'Suave e discreto',
  'Rich & mellow': 'Intenso e acolhedor',
  'Deep & cozy': 'Escuro e aconchegante',
  'Close navigation': 'Fechar navegação',
  'Open navigation': 'Abrir navegação',
  'Collapse sidebar': 'Recolher barra lateral',
  'Expand sidebar': 'Expandir barra lateral',
  'Preference changed for this visit. This browser could not save it.': 'Preferência alterada para esta visita. O navegador não conseguiu salvá-la.',
  'All changes saved': 'Tudo salvo',
  'Not saved · export a backup': 'Não salvo · exporte uma cópia',
  'Saving…': 'Salvando…',
  'Browser storage is unavailable. Export a backup to keep your work.': 'O armazenamento do navegador está indisponível. Exporte uma cópia para guardar seu trabalho.',
  'Your saved workspace could not be opened. It has been left untouched; export this session to keep new work.': 'Não foi possível abrir a área de trabalho salva. Seus dados foram preservados. Exporte esta sessão para guardar as novas alterações.',
  'Nothing to undo yet.': 'Ainda não há nada para desfazer.',
  'One step back.': 'Alteração desfeita.',
  'Nothing to redo yet.': 'Ainda não há nada para refazer.',
  'One step forward.': 'Alteração refeita.',
  'Untitled board': 'Quadro sem título',
  'Untitled calculation': 'Cálculo sem título',
  'Untitled': 'Sem título',
  'calculator': 'calculadora',
  'Calculator': 'Calculadora',
  'CALCULATOR {number}': 'CALCULADORA {number}',
  'Line {number} operation': 'Operação da linha {number}',
  'Line {number} expression': 'Expressão da linha {number}',
  'Line {number} annotation': 'Anotação da linha {number}',
  '= Set': '= Definir',
  '+ Add': '+ Somar',
  '− Subtract': '− Subtrair',
  '× Multiply': '× Multiplicar',
  '÷ Divide': '÷ Dividir',
  'A little context…': 'Um pouco de contexto…',
  'Delete line': 'Excluir linha',
  'Move {name}; use arrow keys': 'Mover {name} com as setas',
  'Drag to move · arrow keys also work': 'Arraste para mover · as teclas de seta também funcionam',
  'Resize {name}; use arrow keys': 'Redimensionar {name} com as setas',
  'Drag to resize · arrow keys also work': 'Arraste para redimensionar · as teclas de seta também funcionam',
  '{name} resized to {width} × {height}.': 'Novo tamanho de {name}: {width} × {height}.',
  'Reset size': 'Restaurar tamanho',
  'Calculator size reset.': 'Tamanho da calculadora restaurado.',
  'Options for {name}': 'Opções de {name}',
  'Calculator title': 'Título da calculadora',
  'Calculator description': 'Descrição da calculadora',
  'Add a description…': 'Adicione uma descrição…',
  'EXPRESSION': 'EXPRESSÃO',
  'ANNOTATION': 'ANOTAÇÃO',
  'Add a line': 'Adicionar linha',
  'Number format': 'Formato numérico',
  'NUMBER': 'NÚMERO',
  'Calculator total': 'Total da calculadora',
  'Copy total': 'Copiar total',
  'Copy total as a number': 'Copiar total como número',
  'Check a line': 'Revise uma linha',
  'Fix the highlighted expression to calculate the total.': 'Corrija a expressão destacada para calcular o total.',
  '{count} calculator': '{count} calculadora',
  '{count} calculators': '{count} calculadoras',
  'All calculators fitted to the canvas.': 'Todas as calculadoras foram enquadradas.',
  'A little order, a little breathing room.': 'Tudo organizado, com espaço para pensar.',
  'This board is full. Start a new board for your next ideas.': 'Este quadro está cheio. Crie outro para suas próximas ideias.',
  'New calculator added. Give it a title.': 'Nova calculadora adicionada. Dê um título a ela.',
  'This board is full. Start a new board.': 'Este quadro está cheio. Crie um novo quadro.',
  '{name} (copy)': '{name} (cópia)',
  'A fresh take on the same idea.': 'Uma nova versão da mesma ideia.',
  'Calculator removed.': 'Calculadora excluída.',
  'Undo': 'Desfazer',
  'Make room on the board before restoring this calculator.': 'Libere espaço no quadro antes de restaurar esta calculadora.',
  'Calculator restored.': 'Calculadora restaurada.',
  'Time for another calculator—this one has 200 lines.': 'Hora de outra calculadora: esta já tem 200 linhas.',
  'A color for this thought': 'Uma cor para esta ideia',
  'Green': 'Verde',
  'Lavender': 'Lavanda',
  'Peach': 'Pêssego',
  'Blue': 'Azul',
  'Pink': 'Rosa',
  'Yellow': 'Amarelo',
  'Rename calculator': 'Renomear calculadora',
  'Duplicate calculator': 'Duplicar calculadora',
  'Delete calculator': 'Excluir calculadora',
  'Calculator options': 'Opções da calculadora',
  'Close dialog': 'Fechar janela',
  'You have 50 boards. Export a backup and make room for a new one.': 'Você tem 50 quadros. Exporte uma cópia e libere espaço para outro.',
  'A fresh space.': 'Um novo espaço.',
  'Give your next set of what-ifs a home.': 'Dê um lugar às suas próximas possibilidades.',
  'Board name': 'Nome do quadro',
  'The next big thing': 'A próxima grande ideia',
  'A little context': 'Um pouco de contexto',
  '(optional)': '(opcional)',
  'What are you working out?': 'O que você está planejando?',
  'Maybe later': 'Agora não',
  'Create board': 'Criar quadro',
  'You have reached 50 boards.': 'Você chegou ao limite de 50 quadros.',
  'Board duplicated. Explore another possibility.': 'Quadro duplicado. Explore outra possibilidade.',
  'Board removed.': 'Quadro excluído.',
  'Make room before restoring this board.': 'Libere espaço antes de restaurar este quadro.',
  'Board restored.': 'Quadro restaurado.',
  'A little backup for peace of mind.': 'Cópia de segurança exportada.',
  'Import would exceed 50 boards. Make room first.': 'A importação ultrapassaria 50 quadros. Libere espaço primeiro.',
  '{count} board imported. Welcome back.': '{count} quadro importado.',
  '{count} boards imported. Welcome back.': '{count} quadros importados.',
  'That file is not valid JSON. Choose a Margin backup.': 'Este arquivo não é um JSON válido. Escolha uma cópia do Margin.',
  'This is not a valid Margin workspace. Choose a JSON backup exported from Margin.': 'Este não é um arquivo válido do Margin. Escolha uma cópia JSON exportada pelo Margin.',
  'Fix the highlighted line before copying the total.': 'Corrija a linha destacada antes de copiar o total.',
  '{total} copied.': '{total} copiado.',
  'Your total, ready to copy.': 'Seu total, pronto para copiar.',
  'Select this number and copy it with Ctrl+C or ⌘C.': 'Selecione este número e copie com Ctrl+C ou ⌘C.',
  'Total to copy': 'Total para copiar',
  'Rename board': 'Renomear quadro',
  'Duplicate board': 'Duplicar quadro',
  'Undo last change': 'Desfazer última alteração',
  'Redo last change': 'Refazer última alteração',
  'Delete board': 'Excluir quadro',
  'Export workspace': 'Exportar área de trabalho',
  'Import a workspace': 'Importar área de trabalho',
  'Print this board': 'Imprimir este quadro',
  'Export and import': 'Exportação e importação',
  'Give your board a name.': 'Dê um nome ao seu quadro.',
  '{name} moved.': 'Posição de {name} atualizada.',
  'Enter a number or expression.': 'Digite um número ou uma expressão.',
  'This expression is too long.': 'Esta expressão é longa demais.',
  'Use commas for thousands: 1,500.': 'Use vírgulas para milhares: 1,500. Para decimais, use ponto: 1.5.',
  'Use numbers, + − × ÷ ^, %, and parentheses.': 'Use números, parênteses e os operadores + − × ÷ ^ e %.',
  'Try a shorter expression.': 'Tente uma expressão mais curta.',
  'This result is outside the supported range.': 'Este resultado está fora do intervalo permitido.',
  'Too many nested operations.': 'Há operações aninhadas demais.',
  'Close the parentheses to finish this line.': 'Feche os parênteses para concluir esta linha.',
  'Add a number to finish this line.': 'Adicione um número para concluir esta linha.',
  'A number cannot be divided by zero.': 'Um número não pode ser dividido por zero.',
  'There is an extra closing parenthesis.': 'Há um parêntese de fechamento a mais.',
  'Add an operator between numbers.': 'Adicione um operador entre os números.',
  'Choose a valid line operation.': 'Escolha uma operação válida para a linha.',
  'The total is outside the supported range.': 'O total está fora do intervalo permitido.',
  'My scratchpad': 'Meu rascunho',
  'A little space for your everyday what-ifs.': 'Um espaço para as possibilidades do dia a dia.',
  'Monthly rhythm': 'Ritmo do mês',
  'The essentials, with room to breathe.': 'O essencial, com uma folga no orçamento.',
  'The monthly income': 'Renda do mês',
  'A place to call home': 'Um lugar para morar',
  'Groceries + coffee': 'Mercado + café',
  'The subscriptions': 'Assinaturas',
  'A gift to future me': 'Uma reserva para o meu futuro',
  'A weekend away': 'Um fim de semana fora',
  'Two people. Three days. No alarm clocks.': 'Duas pessoas. Três dias. Sem despertador.',
  'Flights for two': 'Passagens para dois',
  'A cozy little stay': 'Uma estadia aconchegante',
  'Good food, of course': 'Comida boa, é claro',
  'A little wandering': 'Passeios pela cidade',
  'That travel credit': 'Aquele crédito de viagem',
  'After the trip': 'Depois da viagem',
  'Change the hotel price to see what you’ll have left.': 'Mude a diária do hotel e veja quanto sobra.',
  'Monthly balance': 'Saldo do mês',
  'Trip cost': 'Custo da viagem',
  'The side project': 'O projeto paralelo',
  'Good work deserves a little working out.': 'As contas por trás do projeto.',
  'Design · 48 hours': 'Design · 48 horas',
  'Development': 'Desenvolvimento',
  'Tools & resources': 'Ferramentas e recursos',
  'Set aside for later': 'Reserva para depois'
};

export const getLanguage = () => language;
export const getLocale = () => LANGUAGES.find((item) => item.id === language).locale;
export function setLanguage(value) {
  language = LANGUAGES.some((item) => item.id === value) ? value : 'en';
  if (globalThis.document) document.documentElement.lang = language;
}
export function t(source, values = {}) {
  const message = (language === 'pt-BR' ? portuguese[source] : english[source]) ?? english[source] ?? source;
  return message.replace(/\{(\w+)\}/g, (match, key) => Object.hasOwn(values, key) ? String(values[key]) : match);
}
export function localizeStatic(root = document) {
  for (const [marker, attribute] of [['data-i18n', null], ['data-i18n-label', 'aria-label'], ['data-i18n-title', 'title'], ['data-i18n-placeholder', 'placeholder'], ['data-i18n-content', 'content']]) {
    root.querySelectorAll(`[${marker}]`).forEach((element) => {
      const text = t(element.getAttribute(marker));
      if (attribute) element.setAttribute(attribute, text);
      else element.textContent = text;
    });
  }
  // Only fixed, trusted interface copy is marked as HTML. User content is never translated.
  root.querySelectorAll('[data-i18n-html]').forEach((element) => { element.innerHTML = t(element.dataset.i18nHtml); });
}

function saveHelp() {
  const entries = [
    ['check-circle', 'saved', 'Saved', 'Your latest changes are saved in this browser.'],
    ['clock', 'saving', 'Saving…', 'Margin is saving your changes.'],
    ['alert', 'warning', 'Needs attention', 'Check the warning in the toolbar. Export a backup if saving fails, or choose Review if another tab has edits.']
  ];
  return `<ul class="save-legend">${entries.map(([symbol, phase, label, message]) =>
    `<li data-phase="${phase}">${icon(symbol)}<div><strong>${t(label)}</strong> ${t(message)}</div></li>`).join('')}</ul>`;
}

export function helpContent(expandLines = true, zoomWithWheel = false) {
  // Each pair shares the same markup and topic order in both languages.
  const text = (en, pt) => language === 'pt-BR' ? pt : en;
  const paragraph = (en, pt) => `<p>${text(en, pt)}</p>`;
  const topic = (title, symbol, body, open = false) => `
    <details class="help-topic"${open ? ' open' : ''}>
      <summary><h3>${icon(symbol)}<span>${title}</span>${icon('chevron-down', 'topic-chevron')}</h3></summary>
      <div class="topic-body">${body}</div>
    </details>`;
  const wheel = text('Mouse wheel', 'Roda do mouse');
  const ctrlWheel = text('Ctrl + wheel', 'Ctrl + roda do mouse');
  const shortcuts = [
    [t('New calculator'), 'N'],
    [text('Next line', 'Próxima linha'), 'Enter'],
    [text('Insert a line below', 'Inserir linha abaixo'), 'Shift + Enter'],
    [text('Select / pan', 'Selecionar / deslocar'), 'V / H'],
    [text('Pan while dragging', 'Deslocar ao arrastar'), text('Hold Space', 'Segure Espaço')],
    [t('Fit all calculators'), 'F'],
    [text('Zoom at the pointer', 'Ajustar o zoom no ponto do cursor'), zoomWithWheel ? wheel : ctrlWheel],
    [text('Scroll vertically', 'Rolar na vertical'), zoomWithWheel ? ctrlWheel : wheel],
    [text('Scroll horizontally', 'Rolar na horizontal'), text('Shift + wheel', 'Shift + roda do mouse')],
    [t('Undo'), 'Ctrl + Z'],
    [text('Redo', 'Refazer'), 'Ctrl + Shift + Z'],
    [t('Duplicate calculator'), 'Ctrl + D'],
    [text('Close a menu or cancel a drag', 'Fechar um menu ou cancelar um arraste'), 'Esc'],
    [t('Help'), '?']
  ];
  return `<div class="help-guide">
    <p class="help-intro">${text('Choose a topic to see how it works on your board.', 'Escolha um assunto para ver como usar o recurso no seu quadro.')}</p>
    ${topic(text('Calculator lines', 'Linhas da calculadora'), 'note', `
      ${paragraph('Pick an operator on the left, enter a number or expression in the middle, and describe it on the right. Each row updates the running total, from top to bottom.',
        'Escolha a operação à esquerda, digite um número ou uma expressão no centro e acrescente uma anotação à direita. Cada linha atualiza o total acumulado, de cima para baixo.')}
      <div class="help-example"><strong>+</strong><code>3 × 95</code><span>${text('Three nights at a hotel', 'Três diárias de hotel')}</span></div>
      ${paragraph('This line adds 285 to the total. Use <code>=</code> to set a new starting value. Press <kbd>Enter</kbd> to move to the next line or create one at the end.',
        'Essa linha soma 285 ao total. Use <code>=</code> para definir um novo valor inicial. Pressione <kbd>Enter</kbd> para ir à próxima linha ou criar uma no fim da lista.')}
      ${paragraph('At the bottom of a line’s <strong>⋯</strong> menu, choose <strong>Top</strong> or <strong>Bottom</strong> to move it to the first or last position. <strong>Up</strong> and <strong>Down</strong> move it one place.',
        'No fim do menu <strong>⋯</strong> da linha, escolha <strong>Início</strong> ou <strong>Fim</strong> para levá-la à primeira ou à última posição. <strong>Subir</strong> e <strong>Descer</strong> movem a linha uma posição.')}
      ${paragraph('The same menu lets you delete the line or choose <strong>Exclude from total</strong>. An excluded line is crossed out and stays editable. Choose <strong>Include in total</strong> to use it again.',
        'Nesse mesmo menu, você pode excluir a linha ou escolher <strong>Desconsiderar no total</strong>. A linha fica riscada e continua editável. Escolha <strong>Incluir no total</strong> para voltar a usá-la.')}
    `, expandLines)}
    ${topic(text('Numbers and expressions', 'Números e expressões'), 'plus', `
      ${paragraph('Expressions follow the usual order of operations. Try <code>(24 + 6) × 2</code>, <code>2 ^ 3</code> for a power, or <code>150 × 20%</code> for a percentage. You can also type <code>*</code> and <code>/</code> to multiply and divide.',
        'As expressões seguem a ordem usual das operações. Experimente <code>(24 + 6) × 2</code>, <code>2 ^ 3</code> para uma potência ou <code>150 × 20%</code> para uma porcentagem. Você também pode usar <code>*</code> e <code>/</code> para multiplicar e dividir.')}
      ${paragraph('The <strong>Numbers</strong> button sets the separators for this board. Choose period decimals (<code>1,234.50</code>) or comma decimals (<code>1.234,50</code>). Pasting a number into an expression adds the matching thousands separator. An ambiguous number such as <code>1.234</code> follows the board’s setting.',
        'O botão <strong>Entrada</strong> define os separadores do quadro. Use ponto para decimais (<code>1,234.50</code>) ou vírgula (<code>1.234,50</code>). Ao colar um número em uma expressão, o Margin insere o separador de milhares correspondente. Um número ambíguo como <code>1.234</code> segue o formato do quadro.')}
      ${paragraph('Changing formats converts recognized numbers, even in unfinished expressions. If a line needs review, its total and any linked totals wait until you edit the expression or choose <strong>Use as written</strong>. New boards use the current interface language’s format.',
        'Ao trocar o formato, o Margin converte os números reconhecidos, mesmo em expressões incompletas. Se uma linha precisar de revisão, o total e os totais vinculados aguardam até você editar a expressão ou escolher <strong>Usar como está</strong>. Quadros novos usam o formato do idioma atual da interface.')}
      ${paragraph('<strong>Copy total</strong> keeps full precision. A decimal such as <code>1.234</code> copies as <code>1.2340</code> so it keeps its value when pasted into a board with comma decimals.',
        '<strong>Copiar total</strong> preserva a precisão do cálculo. Ao copiar um número decimal como <code>1,234</code>, você obtém <code>1,2340</code>. Isso mantém o valor ao colar em um quadro que usa ponto como separador decimal.')}
    `)}
    ${topic(text('Linked totals', 'Totais vinculados'), 'link', `
      ${paragraph('Type <code>@</code> in an expression and choose a calculator on this board, or click <strong>Link total</strong>. You can use the link in a formula such as <code>@[Budget] × 20%</code>.',
        'Digite <code>@</code> em uma expressão e escolha uma calculadora do mesmo quadro ou clique em <strong>Vincular total</strong>. Você pode usar o vínculo em uma fórmula como <code>@[Orçamento] × 20%</code>.')}
      ${paragraph('Renaming a calculator updates its name in every linked expression. Calculators with the same title have numbered labels. In the starter board, change the nightly rate in <strong>A weekend away</strong> and watch <strong>After the trip</strong> update.',
        'Ao renomear uma calculadora, o nome muda em todas as expressões vinculadas. Calculadoras com o mesmo título recebem números para diferenciá-las. No quadro inicial, altere a diária em <strong>Um fim de semana fora</strong> e veja o saldo mudar em <strong>Depois da viagem</strong>.')}
      ${paragraph('A missing source or a circular link shows an error on its line. Undo can restore a deleted source.', 'Se a calculadora de origem for excluída ou se houver uma referência circular, a linha exibirá um erro. Use Desfazer para recuperar uma calculadora excluída.')}
    `)}
    ${topic(text('Moving and resizing', 'Mover e redimensionar'), 'resize', `
      ${paragraph('Click or tap the board name in the top bar to hide or show the editable board details. You can still choose <strong>New calculator</strong> when the header is collapsed. On mobile, use <strong>+</strong> beside the board’s <strong>⋯</strong> menu. Margin remembers your choice in this browser.',
        'Clique ou toque no nome do quadro na barra superior para ocultar ou mostrar a área de edição do quadro. O botão <strong>Nova calculadora</strong> continua disponível com o cabeçalho recolhido. No celular, toque em <strong>+</strong> ao lado do menu <strong>⋯</strong> do quadro. O Margin guarda sua escolha neste navegador.')}
      ${paragraph('<strong>Cards.</strong> Drag the top edge to move a calculator or the bottom-right corner to resize it. Double-click that corner, or focus it and press Enter, to fit the contents. The calculator menu also offers <strong>Reset size</strong>. Short cards scroll inside and keep the total visible.',
        '<strong>Calculadoras.</strong> Arraste a borda superior para mover a calculadora ou o canto inferior direito para redimensioná-la. Clique duas vezes nesse canto ou selecione-o com Tab e pressione Enter para ajustar o tamanho ao conteúdo. O menu da calculadora também oferece a opção <strong>Restaurar tamanho</strong>. Quando a altura é reduzida, você pode rolar o conteúdo sem perder o total de vista.')}
      ${paragraph('<strong>Columns.</strong> Drag the divider between Expression and Annotation. It leaves room for the Expression heading and the longest entry that fits. Long expressions and annotations wrap. Double-click the divider to reset it.',
        '<strong>Colunas.</strong> Arraste a divisória entre Expressão e Anotação. Ela reserva espaço para o título Expressão e para a entrada mais longa que couber. Expressões e anotações longas ocupam mais de uma linha. Clique duas vezes na divisória para restaurar a largura padrão.')}
      ${paragraph('Focus a card handle or column divider and use the arrow keys for small adjustments. Hold Shift for larger steps.',
        'Selecione uma alça da calculadora ou a divisória das colunas com Tab e use as setas para fazer pequenos ajustes. Mantenha Shift pressionada para ajustes maiores.')}
      ${paragraph('In desktop Freeform, the wheel scrolls vertically by default. Hold Ctrl (or ⌘) to zoom at the pointer in 10% steps. To swap these controls, open <strong>Board options</strong> (⋯) and check <strong>Zoom with the scroll wheel</strong>. Margin remembers this choice for all boards in this browser.',
        'Na visualização livre do computador, a roda do mouse rola o quadro na vertical por padrão. Segure Ctrl (ou ⌘) para ajustar o zoom de 10 em 10 pontos percentuais no ponto do cursor. Para inverter esses controles, abra <strong>Opções do quadro</strong> (⋯) e marque <strong>Zoom com a roda do mouse</strong>. O Margin guarda essa preferência para todos os quadros neste navegador.')}
      ${paragraph('Vertical scrolling moves through a short card first, then the board. Hold Shift to scroll horizontally. The <strong>100%</strong> button in the centered toolbar resets the zoom. List view and small screens use ordinary scrolling.',
        'A rolagem vertical percorre primeiro o conteúdo de uma calculadora de altura reduzida e depois o quadro. Segure Shift para rolar na horizontal. O botão <strong>100%</strong> na barra central restaura o zoom. Na visualização em lista e em telas pequenas, a rolagem funciona normalmente.')}
    `)}
    ${topic(t('Currency conversion'), 'exchange', `
      ${paragraph('Click <strong>Convert</strong> beside the currency menu to convert between Brazilian reais (R$), US dollars (US$) and Chinese yuan (CN¥). Choose a direction, then click <strong>Convert</strong> below the total to check the rate.',
        'Clique em <strong>Converter</strong> ao lado do menu de moedas para converter entre reais (R$), dólares americanos (US$) e yuans chineses (CN¥). Escolha a direção da conversão e clique em <strong>Converter</strong> abaixo do total para consultar a cotação.')}
      ${paragraph('Click again after editing the calculation or to check the latest quote. The panel shows the quote date in Brasília time and identifies a cached quote if the service is unavailable.',
        'Clique novamente após alterar o cálculo ou para consultar a cotação mais recente. O painel mostra a data e a hora da cotação no horário de Brasília e avisa quando usa uma cotação salva porque o serviço está indisponível.')}
      ${paragraph('AwesomeAPI supplies the midpoint between the buying and selling rates, excluding fees and taxes. The request contains only the currency pair. Your amounts and notes stay in this browser.',
        'A AwesomeAPI fornece as cotações de compra e venda. O Margin usa a média entre as duas, sem tarifas nem impostos. A consulta envia apenas o par de moedas. Seus valores e anotações ficam neste navegador.')}
    `)}
    ${topic(text('Saving and backups', 'Salvamento e cópias de segurança'), 'check-circle', `
      ${paragraph('The icon in the top bar shows the save status for this browser.', 'O ícone na barra superior indica se suas alterações foram salvas neste navegador.')}
      ${saveHelp()}
      ${paragraph('In <strong>Export</strong>, export a JSON backup to keep or transfer your work. <strong>Import a workspace</strong> adds boards. <strong>Restore a backup</strong> replaces the workspace after confirmation. You can undo a restore.',
        'No menu <strong>Exportar</strong>, salve uma cópia de segurança em JSON para guardar ou transferir seu trabalho. <strong>Importar uma área de trabalho</strong> adiciona quadros. <strong>Restaurar uma cópia</strong> substitui a área de trabalho após sua confirmação. Você pode desfazer a restauração.')}
      ${paragraph('Each tab remembers its open board. Edits to different boards merge automatically, and you can still undo and redo your own edits. If two tabs change the same board at once, choose <strong>Review</strong> to see your options. Recovery copies can help recover pending edits after a reload.',
        'Cada aba guarda o quadro aberto. Alterações em quadros diferentes são combinadas automaticamente, e você ainda pode desfazer e refazer suas próprias edições. Se duas abas alterarem o mesmo quadro ao mesmo tempo, escolha <strong>Revisar</strong> para ver as opções. Uma cópia de recuperação pode ajudar a recuperar alterações pendentes depois que a página for recarregada.')}
    `)}
    ${topic(text('Keyboard shortcuts', 'Atalhos de teclado'), 'enter', `
      ${paragraph('On a Mac, use ⌘ in place of Ctrl. Letter shortcuts are available when you are outside a text field.', 'No Mac, use ⌘ no lugar de Ctrl. Os atalhos de letras funcionam quando o cursor está fora de um campo de texto.')}
      <dl class="shortcut-grid">${shortcuts.map(([action, keys]) => `<div class="shortcut"><dt>${action}</dt><dd><kbd>${keys}</kbd></dd></div>`).join('')}</dl>
    `)}
    <footer class="help-footnote">${text('Margin uses the', 'O Margin usa as paletas do')} <a href="https://catppuccin.com/palette/" target="_blank" rel="noopener noreferrer">Catppuccin</a>${text(' palettes.', '.')}</footer>
  </div>`;
}
