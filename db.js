// All IndexedDB code lives here, so the rest of the game never touches it directly.
const DB = (() => {
  const NAME = "myGameDB";
  const VERSION = 2; // raise this when you add or change stores
  let connection;

  function open() {
    if (connection) return Promise.resolve(connection);
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(NAME, VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        // Only create what is missing, so existing saves are kept.
        const has = (name) => db.objectStoreNames.contains(name);
        if (!has("saves")) db.createObjectStore("saves", { keyPath: "id", autoIncrement: true });
        if (!has("settings")) db.createObjectStore("settings");
        if (!has("scores")) db.createObjectStore("scores", { keyPath: "run" });
      };
      request.onsuccess = () => {
        connection = request.result;
        connection.onversionchange = () => { connection.close(); connection = null; };
        connection.onclose = () => (connection = null);   // reopen if the browser drops it
        resolve(connection);
      };
      request.onerror = () => reject(request.error);
    });
  }

  // Run one operation and resolve once the transaction has finished.
  async function run(storeName, mode, operation) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const request = operation(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  }

  return {
    saveGame:     (data) => run("saves", "readwrite", (s) => s.put(data)),
    getSaves:     ()     => run("saves", "readonly",  (s) => s.getAll()),
    deleteSave:   (id)   => run("saves", "readwrite", (s) => s.delete(id)),
    saveProgress: (data) => run("settings", "readwrite", (s) => s.put(data, "progress")),
    getProgress:  ()     => run("settings", "readonly",  (s) => s.get("progress")),
    saveScore:    (data) => run("scores", "readwrite", (s) => s.put(data)),
    getScores:    ()     => run("scores", "readonly",  (s) => s.getAll()),
    saveSettings: (data) => run("settings", "readwrite", (s) => s.put(data, "options")),
    getSettings:  ()     => run("settings", "readonly",  (s) => s.get("options")),
  };
})();
