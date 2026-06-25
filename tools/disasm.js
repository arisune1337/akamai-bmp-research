// Structural disassembler for the embedded Akamai BMP VM bytecode blobs.
// Format (reverse-engineered): tag-length-value stream.
//   0x8f u32          FUNC block header (u32 = body byte length)
//   0xd2 / 0x43       frame prologue / call-return markers
//   0xff u16 str      LOAD identifier / property name  (also 2-char var names)
//   0x7e u16 str      PUSH string literal (object root, e.g. "window")
//   0x7f b [..]       GET member / CALL method (b = arg flags)
//   0x4f b            PUSH int8 constant
//   0x96 b            STORE -> variable
//   0x54 ...          PUSH number/typed constant
//   0x29 u16 b        JUMP / branch (loop back-edges)
//   0xfd              DECLARE var
//   0x33 b / 0x2b     binary op / add
const fs = require('fs');

function disasm(buf, name) {
  let i = 0, out = [];
  const u16 = () => { const v = (buf[i] << 8) | buf[i + 1]; i += 2; return v; };
  const u32 = () => { const v = buf.readUInt32BE(i); i += 4; return v; };
  const str = (n) => { const s = buf.toString('latin1', i, i + n); i += n; return s; };
  const hex = (n) => { const s = [...buf.slice(i, i + n)].map(b => b.toString(16).padStart(2, '0')).join(' '); i += n; return s; };
  out.push(`===== ${name} (${buf.length} bytes) =====`);
  while (i < buf.length) {
    const off = i, op = buf[i++];
    switch (op) {
      case 0x8f: { const len = u32(); out.push(`${off.toString().padStart(4)}: FUNC          len=${len}`); break; }
      case 0xff: { const n = u16(); out.push(`${off.toString().padStart(4)}: LOAD   "${str(n)}"`); break; }
      case 0x7e: { const n = u16(); out.push(`${off.toString().padStart(4)}: PUSHSTR"${str(n)}"`); break; }
      case 0x7f: { const f = buf[i++]; if (f === 0x00 && buf[i] === 0x1a) { const det = hex(4); out.push(`${off.toString().padStart(4)}: CALL   (${det})`); } else { out.push(`${off.toString().padStart(4)}: GETm   flag=${f}`); } break; }
      case 0x4f: { const v = buf[i++]; out.push(`${off.toString().padStart(4)}: PUSHi  ${v}`); break; }
      case 0x96: { const v = buf[i++]; out.push(`${off.toString().padStart(4)}: STORE  slot=${v}`); break; }
      case 0x54: { const det = hex(8); out.push(`${off.toString().padStart(4)}: PUSHnum ${det}`); break; }
      case 0x29: { const det = hex(4); out.push(`${off.toString().padStart(4)}: JUMP   ${det}`); break; }
      case 0xfd: { out.push(`${off.toString().padStart(4)}: DECLvar`); break; }
      case 0xd2: { out.push(`${off.toString().padStart(4)}: PROLOG`); break; }
      case 0x43: { out.push(`${off.toString().padStart(4)}: RET/CALL`); break; }
      case 0x33: { const v = buf[i++]; out.push(`${off.toString().padStart(4)}: BINOP  ${v}`); break; }
      case 0xa0: { const det = hex(2); out.push(`${off.toString().padStart(4)}: CONSTtag ${det}`); break; }
      case 0xe8: { const det = hex(3); out.push(`${off.toString().padStart(4)}: NUM32  ${det}`); break; }
      case 0x85: { out.push(`${off.toString().padStart(4)}: POP/END`); break; }
      case 0x9a: case 0x8d: case 0x6f: case 0xd4: case 0xd7: { out.push(`${off.toString().padStart(4)}: op_${op.toString(16)}`); break; }
      default: { out.push(`${off.toString().padStart(4)}: .byte 0x${op.toString(16)}`); }
    }
  }
  return out.join('\n');
}

const blobs = fs.readFileSync('decoded_strings.txt', 'utf8').split('\n').filter(s => s.length > 200);
const out = blobs.map((b, idx) => disasm(Buffer.from(b, 'base64'), `BLOB ${idx}`)).join('\n\n');
fs.writeFileSync('disasm.txt', out);
// print blob1 (the fingerprint serializer) up to ~120 ops
console.log(disasm(Buffer.from(blobs[1], 'base64'), 'BLOB 1').split('\n').slice(0, 90).join('\n'));
