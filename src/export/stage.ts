/** Off-screen container in which finished pages are laid out for export. */
export async function withStage<T>(pages: HTMLElement[], run: () => Promise<T> | T): Promise<T> {
  const stage = document.createElement('div');
  stage.className = 'rs-stage';
  stage.setAttribute('aria-hidden', 'true');
  stage.inert = true;
  stage.append(...pages);
  document.body.append(stage);
  try {
    await Promise.all([...stage.querySelectorAll('img')].map((img) => img.decode().catch(() => undefined)));
    return await run();
  } finally {
    stage.remove();
  }
}
