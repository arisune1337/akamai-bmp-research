# Akamai Bot Manager Client — Static & Dynamic Analysis

> **Educational security research.** This repository documents the reverse engineering of a commercial bot-detection client-side script for academic and defensive purposes. No bypass code is included or intended.

---

## Overview

This project is a comprehensive analysis of a heavily obfuscated JavaScript payload deployed by **Akamai Bot Manager** (BMP). The script is responsible for collecting device fingerprints, behavioral biometrics, and bot/automation signals on protected web pages, then transmitting encrypted telemetry to Akamai's infrastructure.

The analysis covers:

- Multi-layer obfuscation techniques (control-flow flattening, XOR string arrays, jsfuck constants)
- An embedded stack-based bytecode VM with a custom TLV instruction set
- All fingerprinting surfaces probed by the script
- The telemetry serialization pipeline and `sensor_data` wire format
- Headless/automation detection heuristics
- Cryptographic primitives (SHA-256, XOR+base62)

---

## Repository Layout

```
akamai-bmp-research/
├── docs/
│   ├── architecture.md        # High-level script architecture
│   ├── obfuscation-layers.md  # Each obfuscation technique dissected
│   ├── vm-opcodes.md          # Full VM opcode reference table
│   ├── fingerprinting.md      # Every fingerprint surface catalogued
│   ├── telemetry-format.md    # sensor_data wire format documentation
│   └── methodology.md         # Analysis approach & tooling
├── tools/
│   └── disasm.js              # TLV bytecode disassembler (Node.js)
├── findings/
│   ├── decoded-strings.txt    # 450+ strings recovered at runtime
│   └── vm-disasm.txt          # Full disassembly of both VM program blobs
└── README.md
```

---

## Key Findings

### Obfuscation Stack

| Layer | Technique | Detail |
|---|---|---|
| 1 | Control-flow flattening | 1,026 functions, 35 `switch` dispatchers, 610 cases |
| 2 | Bytecode VM | Payload stored as base64-encoded TLV program blobs |
| 3 | XOR string array | 3 encrypted pools (`vpk`/`z0k`/`Bqk`), decoders `St`/`kY`/`Ox` |
| 4 | jsfuck-style constants | Numbers generated as `+!+[]+!+[]…` via `pCw()` |
| 5 | Dead variable noise | Hundreds of unused `var` declarations |

### Embedded VM

The script contains a stack machine interpreter (TLV format). Two programs are embedded:

- **Blob 0** — field permutation / ordering table for sensor_data assembly
- **Blob 1** — the main serializer lambda (~2,500 bytes)

Within Blob 1, three sub-programs were identified:
- **Program 1** — User-agent sanitizer (`replace(/\|"/g, '')`)
- **Program 2** — Integer-to-string helper (wraps `Number.prototype.toString`)
- **Program 3** — djb2-variant rolling checksum (`gI = gI * 33 + charCodeAt(i)`, 32-bit truncated)
- **Program 4** — Full sensor_data serializer, reads all collected signals and assembles the wire string

### Fingerprint Surfaces

| Category | Signals Collected |
|---|---|
| Navigator | `userAgent`, `userAgentData` (brands, architecture, bitness, model, uaFullVersion), `hardwareConcurrency`, `deviceMemory`, `languages`, `platform`, `plugins`, `connection` |
| Canvas | `getImageData`, `toDataURL`, font metrics (`calcFontMetrics`) |
| WebGL | `UNMASKED_VENDOR_WEBGL`, `UNMASKED_RENDERER_WEBGL` via `WEBGL_debug_renderer_info` |
| Audio | OfflineAudioContext oscillator+analyser hash (`synthesisSpeechHash`) |
| Screen / Environment | `devicePixelRatio`, `matchMedia` (orientation, pointer type), `timeZone` |
| API Presence | ApplePaySession, PublicKeyCredential/WebAuthn, ServiceWorker, SharedWorker, Notification, `performance.memory`, Battery, WebRTC |
| Behavioral Biometrics | `mousemove`, `mouseup`, `keydown`, `keyup`, `pointerdown`, `touchstart/move`, `devicemotion/deviceorientation`; `isTrusted` flag on every event; `untrustedClickCount`, `untrustedKeyDownCount`, `untrustedInputCount`, `missingTrustedEvents` |

### Bot / Automation Detection

The script probes the following signals:
- `navigator.webdriver`
- `window.__playwright__binding__` / `window.runtimePlaywright`
- `collectHeadlessSignals` / `getHeadlessBrowserData`
- `iframeChromium`
- `setBraveSignal`
- `stealthPluginManipulation`
- Native function `toString()` / `[native code]` signature integrity checks (detects monkey-patching and stealth extensions)

### Telemetry & Network Behavior

- **Self-refetch:** Reloads its own script URL with `?t=<timestamp>` cache-buster
- **Cookies read:** `_abck` (bot-score cookie, `~`-delimited fields), `bm_sz`
- **Transmission modes:**
  - **Autopost:** XHR with `withCredentials: true` to origin path (`buildPostData` → `get_telemetry` → `processAutopostRes`), gated on form submit events
  - **Inline header:** Attaches telemetry to subsequent requests as `x-acf-sensor-data` (`getTelemetryHeaderForInline`)
- **Timers:** 100 ms behavioral sampling, 1 s & 3 s heartbeats, 6-hour token renewal
- **Form field tracking (interaction only, no content):** `email`, `password`, `username`, `loginId`, `firstName`, `lastName`, `phone`, `streetAddress`, `zip`

### Cryptography

| Primitive | Detail |
|---|---|
| SHA-256 | Full implementation inside `IRk()`; round constants `0x428a2f98…`, IV `0x6a09e667…`, ROTR via `jOk()` |
| Embedded key | 256-bit, base64-encoded (see `findings/decoded-strings.txt`) |
| Custom base62 | Alphabet: `a3cd9efghiYjklm7opqrs1uvwQxyBz2` |
| Behavior encoding | XOR + base62 over serialized event tuples |

### `sensor_data` Wire Format

```
3;0;1;0;{startTs};{fpHash};{metrics};{encryptedBehavior}
│ │ │ │      │        │        │              │
│ │ │ │      │        │        │              └─ XOR+base62 behavioral events
│ │ │ │      │        │        └─ comma-separated device metrics
│ │ │ │      │        └─ SHA-256(canvas‖webgl‖audio) → base64
│ │ │ │      └─ session start timestamp (ms since epoch)
│ └─┴─┘ version / feature flags
└─ format version
```

### Anti-Analysis / Self-Protection

- `removeCurrentScriptFromDOM` — removes `<script>` tag from DOM after execution
- `reloadScript` / `scheduleScriptReload` — self-reload on tamper detection
- `removeAllEventListeners` — tears down listeners on suspected tampering
- `checkStopProtocol` / `tryAcquireLock` (`aj12_lock`) — concurrency guard
- `CustomErrorAfterFunctionCall` + maximum call stack abuse — anti-debugger traps

---

## Analysis Methodology

1. **Static beautification** — `js-beautify` on the 570 KB single-line source → 15,651 readable lines
2. **Control-flow mapping** — identified 35 switch dispatchers and 1,026 functions
3. **String decoding** — instrumented the three XOR decoder chokepoints (`St` / `kY` / `Ox`) inside a `jsdom` sandbox → 450+ strings recovered
4. **Dynamic sandboxing** — `jsdom` v24 (Node 26) with stubs for Canvas, WebGL, AudioContext, RTCPeerConnection, Battery, Permissions, navigator APIs; behavioral tick simulation (40 × 60 ms)
5. **VM disassembly** — wrote a TLV disassembler; extracted both program blobs from the decoded string table; produced a 1,192-line annotated listing
6. **Program reconstruction** — traced opcode sequences to recover the djb2 checksum and serializer field-assembly order

See [`docs/methodology.md`](docs/methodology.md) for the full walkthrough.

---

## Tools

### `tools/disasm.js` — Bytecode Disassembler

Reads base64-encoded VM program blobs from a `decoded_strings.txt` file and produces an annotated TLV disassembly listing.

```bash
node tools/disasm.js
# writes disasm.txt and prints the first 90 instructions of BLOB 1
```

**Requirements:** Node.js ≥ 18, no npm dependencies.

---

## Opcode Reference

See [`docs/vm-opcodes.md`](docs/vm-opcodes.md) for the complete opcode table.

---

## Limitations & Caveats

- The analyzed sample is a **specific version snapshot**; Akamai rotates scripts frequently.
- Dynamic analysis was conducted in a `jsdom` sandbox — some timing-dependent or GPU-specific paths were not reachable.
- Field semantics for some `sensor_data` abbreviations (`s024`, `swrt`, `cTc`, `iks`, `ift`) remain partially inferred.

---

## Responsible Disclosure

This research was performed on a script obtained via normal browser network inspection. Findings are published for **educational and defensive purposes**: to help developers understand what these systems collect, privacy implications for end users, and how to reason about anti-bot telemetry in their own infrastructure.

No working bypass code was produced or is published here.

---

## License

Research documentation and tooling: [MIT](LICENSE)

The analyzed JavaScript file (`svTgcMXF8B.js`) is copyright Akamai Technologies and is **not** included in this repository.
