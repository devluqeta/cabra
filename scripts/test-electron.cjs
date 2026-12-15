const { app } = require('electron');
app.whenReady().then(() => {
  console.log(JSON.stringify({
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
    sqlite: (() => { try { const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('create table t(x)'); db.prepare('insert into t values (?)').run(1); return db.prepare('select x from t').get().x; } catch (e) { return 'ERR:' + e.message; } })(),
    safeStorage: (() => { try { const { safeStorage } = require('electron'); return { available: safeStorage.isEncryptionAvailable(), backend: safeStorage.getSelectedStorageBackend?.() }; } catch (e) { return 'ERR:' + e.message; } })()
  }, null, 2));
  app.quit();
});
