// Sequential media sink. Keep a disk-backed result alive until its URL is revoked.
async function createRouteRecordingSink(bytesBudget, preferredSuffix, preferDisk) {
  const mib = 1024 * 1024;
  if (!Number.isSafeInteger(bytesBudget) || bytesBudget < 1 ||
      bytesBudget > (preferDisk ? 950 : 32) * mib) {
    throw new Error('Batas ukuran rekaman tidak valid.');
  }

  let dir, name, handle, writer;
  if (preferDisk) {
    const storage = globalThis.navigator && navigator.storage;
    if (!storage || !storage.getDirectory || !storage.estimate ||
        !globalThis.crypto || !crypto.randomUUID) {
      throw new Error('Browser tidak mendukung penyimpanan untuk video panjang.');
    }
    try {
      const { quota, usage } = await storage.estimate();
      const headroom = Math.max(16 * mib, Math.ceil(bytesBudget / 10));
      if (!Number.isFinite(quota) || !Number.isFinite(usage) ||
          quota - usage < bytesBudget + headroom) {
        throw new Error('route-quota');
      }
      dir = await (await storage.getDirectory()).getDirectoryHandle(
        'aryanzz-route-exports', { create: true });
      name = crypto.randomUUID() + (preferredSuffix === 'mp4' ? '.mp4' : '.webm');
      handle = await dir.getFileHandle(name, { create: true });
      writer = await handle.createWritable();
    } catch (err) {
      if (name && dir) await dir.removeEntry(name).catch(() => {});
      throw new Error(err.message === 'route-quota' || err.name === 'QuotaExceededError'
        ? 'Ruang penyimpanan browser tidak cukup untuk video ini. Pilih durasi lebih pendek.'
        : 'Penyimpanan video panjang tidak tersedia di browser ini.', { cause: err });
    }
  }

  let parts = [], total = 0, pending = 0, error;
  let tail = Promise.resolve(), closing, disposal, disposed = false, committed = false;
  const fail = (reason) => (error ||= reason);
  const append = async (blob) => {
    if (closing || disposed) throw new Error('Rekaman sudah ditutup.');
    if (error) throw error;
    if (!blob || !blob.size) return;
    if (!Number.isSafeInteger(blob.size) || total + blob.size > bytesBudget) {
      throw fail(new Error('Ukuran rekaman melewati batas. Pilih durasi lebih pendek.'));
    }
    if (writer && pending + blob.size > 16 * mib) {
      throw fail(new Error('Penyimpanan browser terlalu lambat. Pilih durasi lebih pendek.'));
    }
    total += blob.size;
    if (!writer) { parts.push(blob); return; }
    pending += blob.size;
    const step = tail.then(async () => {
      try {
        if (error || disposed) throw error || new Error('Perekaman dibatalkan.');
        await writer.write(blob);
      } finally { pending -= blob.size; }
    });
    // Observe writer failures even if the MediaRecorder event handler cannot await.
    tail = step.catch((err) => { fail(err); });
    return step;
  };

  return {
    append,
    get size() { return total; },
    finish(expectedMime) {
      if (disposed) return Promise.reject(new Error('Rekaman sudah dibuang.'));
      return closing ||= (async () => {
        await tail;
        if (error) throw error;
        if (disposed || !total) throw new Error('Rekaman tidak menghasilkan video.');
        if (!writer) {
          const result = new Blob(parts, { type: expectedMime });
          parts = [];
          return result;
        }
        await writer.close();
        committed = true;
        const file = await handle.getFile();
        if (disposed || file.size !== total) throw new Error('Ukuran file rekaman tidak cocok.');
        // OPFS may leave File.type blank; slice changes the MIME without reading file bytes.
        return file.type === expectedMime ? file : file.slice(0, file.size, expectedMime);
      })();
    },
    dispose() {
      if (disposal) return disposal;
      disposed = true;
      parts = [];
      return disposal = (async () => {
        await tail;
        if (closing) await closing.catch(() => {});
        if (writer && !committed) await writer.abort().catch(() => {});
        if (dir && name) {
          try { await dir.removeEntry(name); }
          catch (err) { if (err.name !== 'NotFoundError') throw err; }
        }
      })();
    }
  };
}
