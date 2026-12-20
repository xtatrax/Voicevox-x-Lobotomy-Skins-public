// ZIP32, Store. Keep the original PNG bytes and a fixed DOS timestamp.
function makeZip(entries) {
  if (entries.length >= 0xffff) throw new RangeError('Too many ZIP entries');
  const crcTable = Uint32Array.from({length: 256}, (_, c) => {
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    return c;
  });
  const local = [], directory = [], seen = new Set();
  let offset = 0, dirSize = 0;
  for (const {path, data} of entries) {
    if (typeof path !== 'string' || path.length > 65535 || path.includes('..') ||
        path.split('/').some(s => !/^[A-Za-z0-9._-]+$/.test(s) || s.endsWith('.')) ||
        seen.has(path.toLowerCase())) throw new Error('Invalid or duplicate ZIP path');
    seen.add(path.toLowerCase());
    if (!(data instanceof Uint8Array)) throw new TypeError('Expected ZIP file bytes');
    const name = Uint8Array.from(path, c => c.charCodeAt(0));
    const next = offset + 30 + name.length + data.length;
    dirSize += 46 + name.length;
    if (next + dirSize + 22 >= 0xffffffff) throw new RangeError('ZIP32 size exceeded');

    let crc = 0xffffffff;
    for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(12, ((2026 - 1980) << 9) | (12 << 5) | 20, true);
    header.setUint32(14, crc ^ 0xffffffff, true);
    header.setUint32(18, data.length, true);
    header.setUint32(22, data.length, true);
    header.setUint16(26, name.length, true);
    local.push(header, name, data);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 0x0314, true);
    entry.setUint32(38, 0x81a40000, true);
    new Uint8Array(entry.buffer, 6, 26).set(new Uint8Array(header.buffer, 4, 26));
    entry.setUint32(42, offset, true);
    directory.push(entry, name);
    offset = next;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, dirSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...local, ...directory, end], {type: 'application/zip'});
}
