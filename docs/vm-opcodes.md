# VM Opcode Reference

The embedded VM is a **stack machine** using a tag-length-value (TLV) instruction stream. All multibyte integers are big-endian.

## Instruction Encoding

```
[opcode: u8] [operands: variable]
```

String operands are always preceded by a `u16` length field (big-endian).

---

## Opcode Table

| Hex | Mnemonic | Operands | Stack Effect | Description |
|---|---|---|---|---|
| `0x8f` | `FUNC` | `u32 len` | — | Lambda/function header. `len` is the byte length of the following body. |
| `0xd2` | `PROLOG` | — | — | Frame/scope begin marker. |
| `0x43` | `RET_MARK` | — | — | Return-frame or call boundary marker. |
| `0x54` | `RET` | — | pop → return | Return top of stack from lambda. |
| `0xff` | `LOAD` | `u16 n` + `n` bytes | → value | Push named identifier or property name (e.g., local variable, `"length"`, `"charCodeAt"`). |
| `0x7e` | `PUSHSTR` | `u16 n` + `n` bytes | → string | Push string literal (e.g., object root `"window"`, variable name `"gI"`). |
| `0x4f` | `PUSHi8` | `u8 val` | → int | Push small integer constant. `0x4f 0x21` → 33 (the djb2 multiplier). |
| `0x96` | `STORE` | `u8 slot` | pop → slot | Pop stack top and store into variable slot. |
| `0xfd` | `DECL` | — | — | Declare a local variable slot. |
| `0x7f` | `GET / CALL` | `u8 flag [...]` | varies | If `flag == 0x01`: member get (property access). If `flag == 0x00` followed by `0x1a 0x01 0x00 0x01`: method call. |
| `0x33` | `BINOP` | `u8 op` | pop, pop → result | Binary arithmetic/string operation. Known `op` values: `0x02` = multiply, `0x03` = add/concat. |
| `0x2b` | `ADD` | — | pop, pop → result | Shorthand add (equivalent to `BINOP 0x03` in some contexts). |
| `0x29` | `JUMP` | `u16 hi` + `u8 lo` + `u8 flag` | — | Unconditional or conditional branch. Used for loop back-edges. |
| `0xce 0xbd` | `LT_BRANCH` | `u16 offset` | pop, pop → — | Less-than comparison + conditional exit. Used as loop condition (`i < length`). |
| `0xd5` | `TRUNC32` | — | pop → result | Truncate to 32-bit unsigned integer (`>>> 0`). Keeps djb2 accumulator in u32 range. |
| `0xa0` | `CONST_TAG` | `u16 tag` | → value | Push a tagged constant (type depends on tag value). |
| `0xe8` | `NUM32` | `3 bytes` | → number | Push a 3-byte packed number. |
| `0x85` | `POP` | — | pop | Discard top of stack. Also used as a block-end marker. |
| `0x9a` | `op_9a` | — | unknown | Observed but semantics not fully resolved. |
| `0x8d` | `op_8d` | — | unknown | Observed but semantics not fully resolved. |
| `0x6f` | `op_6f` | — | unknown | Observed but semantics not fully resolved. |
| `0xd4` | `op_d4` | — | unknown | Observed but semantics not fully resolved. |
| `0xd7` | `op_d7` | — | unknown | Observed but semantics not fully resolved. |

---

## Annotated Example: Program 3 (djb2 checksum)

```
; function dk(WA):
;   gI = 0
;   for bO = 0; bO < WA.length; bO++:
;     gI = ((gI * 33) + WA.charCodeAt(bO)) >>> 0
;   return gI

192:  FUNC          len=334
197:  PROLOG
198:  RET_MARK

; --- load input parameter "WA" ---
199:  LOAD   "WA"
204:  STORE  slot=0

; --- init accumulator gI = 0 ---
207:  PUSHi8 0
209:  PUSHSTR"gI"
214:  STORE  slot=1

; --- init loop index bO = 0 ---
217:  PUSHi8 0
219:  PUSHSTR"bO"
224:  STORE  slot=2

; --- loop condition: bO < WA.length ---
227:  LOAD   "WA"
232:  LOAD   "length"
240:  LOAD   "bO"
245:  LT_BRANCH  → exit

; --- body: gI = gI * 33 + WA.charCodeAt(bO) ---
256:  LOAD   "WA"
261:  LOAD   "charCodeAt"
273:  GET    flag=01           ; WA.charCodeAt
276:  LOAD   "bO"
281:  CALL   (1a 01 00 01)     ; charCodeAt(bO)

287:  LOAD   "gI"
292:  PUSHi8 33                ; 0x21
295:  BINOP  02                ; gI * 33
298:  BINOP  03                ; + charCodeAt result
301:  TRUNC32                  ; >>> 0  (keep 32-bit)
303:  PUSHSTR"gI"
308:  STORE  slot=1

; --- bO++ ---
311:  LOAD   "bO"
316:  PUSHi8 1
318:  BINOP  03
321:  PUSHSTR"bO"
326:  STORE  slot=2

329:  JUMP   → loop condition

; --- return gI ---
333:  LOAD   "gI"
338:  RET
```

---

## Notes

- Strings in `LOAD` are used both for local variable names (typically 2 chars, e.g., `"gI"`, `"bO"`, `"WA"`) and for JavaScript property names (`"length"`, `"charCodeAt"`, `"push"`).
- `PUSHSTR` is used for object roots that serve as scope roots (e.g., `"window"`, `"bmak"`).
- The VM does **not** have typed registers — everything is an untyped JavaScript value on the stack, consistent with the interpreter running inside a JS engine.
