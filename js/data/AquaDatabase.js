/**
 * Persistencia local para los datos históricos. El JSON generado por el
 * importador se copia a IndexedDB en la primera visita y solo se reemplaza
 * cuando cambia su huella SHA-256.
 */
export class AquaDatabase {
  constructor({ name = 'aquaalert-titicaca', version = 1 } = {}) {
    this.name = name;
    this.version = version;
    this.db = null;
  }

  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.name, this.version);
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('metadata')) db.createObjectStore('metadata', { keyPath:'id' });
        if (!db.objectStoreNames.contains('results')) {
          const results = db.createObjectStore('results', { keyPath:'id' });
          results.createIndex('dataset', 'dataset', { unique:false });
          results.createIndex('station', 'station', { unique:false });
          results.createIndex('parameter', 'parameter_key', { unique:false });
          results.createIndex('status', 'status', { unique:false });
        }
        if (!db.objectStoreNames.contains('points')) db.createObjectStore('points', { keyPath:'id' });
        if (!db.objectStoreNames.contains('pressures')) {
          const pressures = db.createObjectStore('pressures', { keyPath:'id' });
          pressures.createIndex('type', 'type', { unique:false });
        }
        if (!db.objectStoreNames.contains('auxiliary')) db.createObjectStore('auxiliary', { keyPath:'id' });
      };
      request.onsuccess = () => { this.db = request.result; resolve(this.db); };
    });
  }

  request(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  transactionDone(transaction) {
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('Transacción IndexedDB cancelada.'));
    });
  }

  async fetchSource() {
    const response = await fetch('assets/data/ana0003029.json', { cache:'no-store' });
    if (!response.ok) throw new Error(`No se pudo cargar la base histórica (${response.status}).`);
    return response.json();
  }

  async getMetadata() {
    const db = await this.open();
    const transaction = db.transaction('metadata', 'readonly');
    return this.request(transaction.objectStore('metadata').get('ANA0003029'));
  }

  async initialize() {
    const source = await this.fetchSource();
    const current = await this.getMetadata();
    if (!current || current.source_sha256 !== source.metadata.source_sha256) await this.replaceAll(source);
    return this.readAll();
  }

  async replaceAll(source) {
    const db = await this.open();
    const stores = ['metadata', 'results', 'points', 'pressures', 'auxiliary'];
    const transaction = db.transaction(stores, 'readwrite');
    const metadata = transaction.objectStore('metadata');
    const results = transaction.objectStore('results');
    const points = transaction.objectStore('points');
    const pressures = transaction.objectStore('pressures');
    const auxiliary = transaction.objectStore('auxiliary');
    stores.forEach(name => transaction.objectStore(name).clear());
    metadata.put(source.metadata);
    source.results.forEach((row, index) => results.put({ id:index + 1, ...row }));
    source.points.forEach((row, index) => points.put({ id:index + 1, ...row }));
    Object.entries(source.pressures).forEach(([type, rows]) => {
      rows.forEach((row, index) => pressures.put({ id:`${type}:${index + 1}`, type, ...row }));
    });
    auxiliary.put({ id:'parameters', records:source.parameters });
    auxiliary.put({ id:'limnology', records:source.auxiliary.limnology });
    auxiliary.put({ id:'monthly', records:source.auxiliary.monthly });
    auxiliary.put({ id:'sanitary', records:source.auxiliary.sanitary });
    await this.transactionDone(transaction);
  }

  async readAll() {
    const db = await this.open();
    const transaction = db.transaction(['metadata', 'results', 'points', 'pressures', 'auxiliary'], 'readonly');
    const metadataRequest = transaction.objectStore('metadata').get('ANA0003029');
    const resultsRequest = transaction.objectStore('results').getAll();
    const pointsRequest = transaction.objectStore('points').getAll();
    const pressuresRequest = transaction.objectStore('pressures').getAll();
    const auxiliaryRequest = transaction.objectStore('auxiliary').getAll();
    const [metadata, results, points, pressures, auxiliaryRows] = await Promise.all([
      this.request(metadataRequest), this.request(resultsRequest), this.request(pointsRequest),
      this.request(pressuresRequest), this.request(auxiliaryRequest)
    ]);
    const auxiliary = Object.fromEntries(auxiliaryRows.map(row => [row.id, row.records]));
    return { metadata, results, points, pressures, auxiliary };
  }
}
