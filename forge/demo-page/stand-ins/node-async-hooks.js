// Forge stops a call after 25 seconds, so the app's checks look at the time that is left. Nothing stops a call on this page.
export class AsyncLocalStorage {
  run(store, callback) { return callback(); }
  getStore() { return undefined; }
}
