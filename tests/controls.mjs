export async function chooseControl(page, control, value) {
  const field = await control.getAttribute('data-field');
  await control.click();
  await page.locator(`#popover [data-action="set-${field}"][data-${field}=${JSON.stringify(value)}]`).click();
}

export function pasteText(field, text) {
  return field.evaluate((node, value) => {
    node.focus();
    const clipboard = new DataTransfer();
    clipboard.setData('text/plain', value);
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: clipboard });
    // Unhandled synthetic paste events need the browser's normal text insertion.
    if (node.dispatchEvent(event)) document.execCommand('insertText', false, value);
  }, text);
}
