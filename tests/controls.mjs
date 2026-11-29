export async function chooseControl(page, control, value) {
  const field = await control.getAttribute('data-field');
  await control.click();
  await page.locator(`#popover [data-action="set-${field}"][data-${field}=${JSON.stringify(value)}]`).click();
}
