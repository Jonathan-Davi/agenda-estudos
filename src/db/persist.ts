/** Pede ao navegador para não apagar o IndexedDB quando faltar espaço. */
export async function requestPersistentStorage() {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}
