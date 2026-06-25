# Script Architecture

## High-Level Overview

```
svTgcMXF8B.js  (570 KB, single line)
│
├── Obfuscation Shell
│   ├── pCw()          — jsfuck-style numeric constant generator
│   ├── KTk()          — XOR string array initializer (fills l0k[])
│   ├── St() / kY() / Ox()  — three XOR decoder functions (lazy decode + cache)
│   └── 1,026 CFF functions  — all logic flattened into 35 numeric dispatchers
│
├── Core Runtime
│   ├── qI()           — main entry; sets SV = window
│   ├── bmak           — global object holding all collected signals
│   │   ├── startTs    — session start timestamp
│   │   └── sensorData — assembled telemetry string
│   └── ZAw()          — cache installer for decoded string pools
│
├── Fingerprinting Engine
│   ├── Canvas         — getImageData / toDataURL / calcFontMetrics
│   ├── WebGL          — WEBGL_debug_renderer_info extension
│   ├── AudioContext   — OfflineAudioContext oscillator hash (synthesisSpeechHash)
│   ├── Navigator      — UA, UAData, hardwareConcurrency, deviceMemory, languages
│   ├── Screen         — dimensions, colorDepth, devicePixelRatio
│   └── API detection  — ApplePay, WebAuthn, ServiceWorker, SharedWorker, Notification
│
├── Behavioral Monitor
│   ├── Event listeners — mousemove, keydown, scroll, touch, pointer, devicemotion
│   ├── isTrusted gate — separate counters for trusted vs. synthetic events
│   └── Form tracker   — focus/blur/input on PII-named fields (no content)
│
├── Bot/Automation Detection
│   ├── webdriver flag
│   ├── Playwright / Puppeteer globals
│   ├── Headless signals (iframeChromium, collectHeadlessSignals)
│   ├── Brave detection (setBraveSignal)
│   └── Native toString() integrity (stealth plugin detection)
│
├── VM Interpreter (embedded bytecode)
│   ├── Blob 0  — permutation/ordering table for sensor_data field assembly
│   └── Blob 1  — TLV stack machine programs
│       ├── Program 1  — UA sanitizer
│       ├── Program 2  — int→string helper
│       ├── Program 3  — djb2 checksum (rolling 32-bit hash)
│       └── Program 4  — main serializer (~2,500 bytes)
│
├── Cryptography
│   ├── IRk()     — SHA-256 (full implementation)
│   ├── jOk()     — ROTR helper used by SHA-256
│   ├── XOR layer — 256-bit embedded key
│   └── base62    — custom alphabet a3cd9efghiYjklm7opqrs1uvwQxyBz2
│
├── Network / Telemetry
│   ├── sck()     — XHR builder (withCredentials: true)
│   ├── Iwk()     — cookie reader (hunts _abck / ~ delimiter)
│   ├── Autopost  — buildPostData → get_telemetry → sck → processAutopostRes
│   └── Inline    — getTelemetryHeaderForInline → x-acf-sensor-data header
│
└── Anti-Analysis
    ├── removeCurrentScriptFromDOM
    ├── reloadScript / scheduleScriptReload
    ├── removeAllEventListeners
    ├── checkStopProtocol / tryAcquireLock (aj12_lock)
    └── CustomErrorAfterFunctionCall (anti-debugger trap)
```

---

## Execution Flow

```
Page load
    │
    ▼
qI() sets SV = window
    │
    ▼
KTk() initializes l0k[] encrypted string array
    │
    ▼
String decoders (St/kY/Ox) lazily decode strings on first access
    │
    ▼
Fingerprinting APIs called (canvas, WebGL, audio, navigator, screen)
    │
    ▼
Behavioral event listeners attached
    │
    ▼
100ms sampling timer starts (collects mouse/key/scroll batches)
    │
    ▼
1s / 3s heartbeat timers start
    │
    ▼
[user interacts with page]
    │
    ▼
<form> submit event fires  ──────────────────────────────────────┐
    │                                                             │
    ▼                                                             │
VM Program 4 (serializer) runs:                                  │
  → reads all collected signals from bmak                         │
  → applies Blob 0 permutation table                             │
  → builds semicolon-delimited sensor_data string                │
  → XOR+base62 encodes behavioral payload                        │
    │                                                             │
    ▼                                                             │
sck() posts sensor_data via XHR (withCredentials: true)  ◄───────┘
    │
    ▼
processAutopostRes() reads response _abck cookie
    │
    ▼
Subsequent AJAX/fetch: getTelemetryHeaderForInline()
adds x-acf-sensor-data header to outgoing requests
```

---

## String Pool Architecture

Three encrypted pools are maintained, each decoded by a distinct function:

| Pool | Decoder | Cache Variable | Size (approx.) |
|---|---|---|---|
| `vpk` | `St(rPw, gvw, Is)` → `dPw` | installed at line 14119 | ~100 entries |
| `z0k` | `kY(C9w, llw)` → `vEw` | installed at line 14958 | ~200 entries |
| `Bqk` | `Ox(tGw, Pcw, XS, nx)` → `LCw` | installed at line 14976 | ~150 entries |

All pools feed into the same `l0k[]` master array via `ZAw()` (cache installer, line 15562). Each encoded string is decoded on first access and the result replaces the encoded version in the array (lazy memoization).
