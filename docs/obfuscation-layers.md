# Obfuscation Layers

## Layer 1 — Control-Flow Flattening (CFF)

**What it is:** All program logic is restructured into a single giant `switch` dispatcher controlled by a numeric state variable. Instead of a call graph, the script has a flat sequence of numbered states.

**In this script:**
- 1,026 functions
- 35 `switch` statements
- 610 `case` labels

**Why it's used:** Makes static analysis extremely difficult. You cannot follow the control flow by reading the code top-to-bottom; you must simulate the state machine to know which `case` executes next.

**How we worked around it:** Rather than reconstructing the state machine, we extracted specific API-level behaviors using dynamic instrumentation (stub all browser APIs, observe what gets called and with what arguments).

---

## Layer 2 — Bytecode VM

**What it is:** The core payload logic is not present as JavaScript. Instead, two binary blobs (base64-encoded) are embedded in the decoded string table. The giant `switch` dispatcher also serves as a **stack machine interpreter** that executes these blobs.

**In this script:**
- **Blob 0** (~200 bytes): field permutation/ordering table
- **Blob 1** (~2,500 bytes): four sub-programs (UA sanitizer, int→string, djb2 checksum, serializer)

**Instruction format:** Tag-length-value (TLV). Each instruction is `[opcode: u8] [operands]`. See [`vm-opcodes.md`](vm-opcodes.md) for the full table.

**Why it's used:** Even if you successfully de-obfuscate the surrounding JavaScript, the core logic remains opaque unless you also reverse-engineer the VM format.

**How we worked around it:** Wrote a custom TLV disassembler (`tools/disasm.js`) and traced opcode sequences against the string constants (variable names survive in `LOAD` operands).

---

## Layer 3 — XOR Encrypted String Array

**What it is:** All string literals that could identify the script's purpose (API names, cookie names, field abbreviations) are stored encrypted in an array (`l0k[]`). Each string is decoded on first access via an XOR operation and then cached in-place.

**In this script:**
- Three separate encrypted pools: `vpk`, `z0k`, `Bqk`
- Three decoder functions: `St`, `kY`, `Ox`
- Approximately 450 encoded strings total

**Why it's used:** Prevents trivial `grep` / `strings` extraction of identifying constants. A static viewer of the script sees only junk bytes; the real strings only exist in memory at runtime.

**How we worked around it:** Instrumented the output side of each decoder (the three `var X = decoder(...)` assignment sites) inside a live `jsdom` sandbox. Every decoded string was pushed to `window.__decoded[]` as it was produced. This recovered all 452 values without needing to replicate the XOR logic.

---

## Layer 4 — jsfuck-Style Numeric Constants

**What it is:** Every numeric constant in the script is expressed as a JavaScript expression using only `+`, `!`, `[`, and `]`. Example: `33` is written as `+!+[]+!+[]+!+[]+…` (33 repetitions of `+!+[]`).

**In this script:** Function `pCw()` generates these constants. They are computed at load time.

**Why it's used:** Prevents recognition of magic numbers (e.g., the SHA-256 round constants, the 33 djb2 multiplier) by static analysis tools that scan for numeric literals.

**How we worked around it:** jsfuck constants evaluate to ordinary numbers at runtime; they are transparent once the script runs in a JS engine. The disassembled VM bytecode preserves the numeric values directly (e.g., `PUSHi8 33`).

---

## Layer 5 — Dead Variable Noise

**What it is:** Hundreds of `var` declarations that are assigned but never read, or read into expressions whose results are discarded. These fill the name space and make it harder to identify which variables carry actual program state.

**In this script:** Estimated ~300–500 unused variable declarations spread throughout the 15,651-line beautified output.

**Why it's used:** Increases the signal-to-noise ratio for human analysts; also defeats some automated variable-tracing tools that assume every assigned variable is meaningful.

**How we worked around it:** Dynamic instrumentation bypasses this entirely — we observed actual API calls rather than tracing variable assignments.
