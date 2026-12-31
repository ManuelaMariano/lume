// lume. — criação de ZIP em fluxo: um arquivo por vez, sem manter o álbum inteiro na memória do celular.
// Fotos já são comprimidas, então entram como estão (método 0). Tamanho e CRC vão no cabeçalho de cada arquivo,
// o formato mais simples de abrir em qualquer aparelho. A leitura de backups continua com fflate.
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
const MAX_BYTES = 0xFFFFFFFF, MAX_FILES = 65535; // limites do ZIP clássico (4 GB)

/** `add(nome, dados)` recebe Blob ou Uint8Array; `finish()` devolve o Blob final. */
export function createZip() {
  const parts = [], central = [];
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0, count = 0;
  /** Campos comuns aos dois cabeçalhos: versão, UTF-8, método 0, data, CRC, tamanhos e nome. */
  const fields = (v, at, name, crc, size) => { [20, 0x0800, 0, time, date].forEach((x, i) => v.setUint16(at + i * 2, x, true)); v.setUint32(at + 10, crc, true); v.setUint32(at + 14, size, true); v.setUint32(at + 18, size, true); v.setUint16(at + 22, name.length, true); };
  return {
    async add(fileName, data) {
      const bytes = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data;
      const name = new TextEncoder().encode(fileName), crc = crc32(bytes);
      if (offset + bytes.length + name.length + 30 > MAX_BYTES || count >= MAX_FILES) throw new Error('O álbum é grande demais para um único arquivo ZIP.');
      const local = new DataView(new ArrayBuffer(30)); local.setUint32(0, 0x04034B50, true); fields(local, 4, name, crc, bytes.length);
      const entry = new DataView(new ArrayBuffer(46)); entry.setUint32(0, 0x02014B50, true); entry.setUint16(4, 20, true); fields(entry, 6, name, crc, bytes.length); entry.setUint32(42, offset, true);
      parts.push(new Blob([local, name, bytes])); // em Blob, o navegador pode passar o conteúdo para o disco
      central.push(entry, name);
      offset += 30 + name.length + bytes.length; count++;
    },
    finish() {
      const dir = new Blob(central), end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054B50, true); end.setUint16(8, count, true); end.setUint16(10, count, true); end.setUint32(12, dir.size, true); end.setUint32(16, offset, true);
      return new Blob([...parts, dir, end], { type: 'application/zip' });
    },
  };
}
