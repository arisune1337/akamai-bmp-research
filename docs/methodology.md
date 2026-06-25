# Analysis Methodology

## Environment

| Component | Version |
|---|---|
| Node.js | 26.3.1 |
| jsdom | 24.x |
| js-beautify | 1.x |
| Platform | Windows 10 |

The analyzed script (`svTgcMXF8B.js`) was obtained via normal browser network inspection (DevTools → Network tab) on a page protected by Akamai Bot Manager. File size: 570,568 bytes, single line.

---

## Step 1 — Static Beautification

```bash
npx js-beautify svTgcMXF8B.js > svTgcMXF8B.beautified.js
```

Produced a 15,651-line readable file. This enabled:
- Locating the `pCw()` jsfuck constant generator (line 12541)
- Locating `KTk()` XOR string array initializer (line 12560)
- Identifying the three string decoder functions (`St`, `kY`, `Ox`) and their cache-install sites (lines 14119, 14958, 14976)
- Finding the XHR builder `sck()` (line 14565) and cookie reader `Iwk()` (line 14609)

---

## Step 2 — String Array Decoding

The encrypted string array (`l0k`) is decoded lazily at runtime via three XOR decoder functions. Rather than attempting to replicate the XOR logic statically, we instrumented the **output side** of the decoders inside a live sandbox.

### Sandbox Setup

A `jsdom` instance was configured with:
```js
const dom = new JSDOM('<!DOCTYPE html>...', {
  url: 'https://shop.example.com/checkout',
  referrer: 'https://www.google.com/',
  userAgent: UA,
  pretendToBeVisual: true,
  runScripts: 'outside-only'
});
```

All required browser APIs were stubbed on the window object before the script was evaluated:
- `HTMLCanvasElement.prototype.getContext` → fake 2D + WebGL context
- `AudioContext` / `OfflineAudioContext` → stub with deterministic `oncomplete`
- `RTCPeerConnection`, `navigator.getBattery`, `Permissions`, `mediaDevices`
- `performance.memory`, `performance.getEntriesByType`
- `matchMedia`, `speechSynthesis`, `chrome`, `requestIdleCallback`, `requestAnimationFrame`
- `XHRStub` replacing `XMLHttpRequest` (full `open/send/setRequestHeader/addEventListener`)
- `document.currentScript` → pointing to a fake injected `<script>` element

### Decoder Instrumentation

Three patch points in the minified source, applied via string replace before `eval`:

| Original | Patched |
|---|---|
| `var dPw=St(rPw,gvw,Is);` | `…; window.__decoded.push(dPw);` |
| `var vEw=kY(C9w,llw);` | `…; window.__decoded.push(vEw);` |
| `var LCw=Ox(tGw,Pcw,XS,nx);` | `…; window.__decoded.push(LCw);` |

This recovered **452 decoded values**, including 450 plain strings and 2 large binary VM program blobs.

---

## Step 3 — Dynamic Behavioral Simulation

To trigger as many code paths as possible:

- A login form was injected into the DOM
- A behavioral tick loop (40 ticks × 60 ms) dispatched synthetic `mousemove`, `mousedown`, `mouseup`, `keydown`, `keyup`, `scroll` events
- Form fields were filled at tick 4, form submitted at tick 30
- Timers were compressed: `setTimeout` capped at 8 ms effective delay; `setInterval` callbacks fired 8× maximum

---

## Step 4 — VM Blob Extraction & Disassembly

The two VM program blobs were identified in `__decoded` as the only entries with length > 200 characters (both are base64). A custom TLV disassembler was written (`tools/disasm.js`) that iterates the byte stream and emits annotated mnemonics.

Both blobs were fully disassembled → 1,192-line listing (`findings/vm-disasm.txt`).

Program semantics were recovered by:
1. Tracing identifier names loaded via `LOAD` instructions (variable names like `"gI"`, `"WA"`, `"bO"` survive in the bytecode)
2. Cross-referencing constant values (`PUSHi8 33` → djb2 multiplier)
3. Matching opcode sequences to known JavaScript idioms

---

## Step 5 — Attribution Confirmation

Attribution to Akamai Bot Manager was confirmed by convergent evidence from the decoded string table:

- Global object name `bmak`
- Cookie names `_abck`, `bm_sz`
- Field names `startTs`, `sensorData`, `get_telemetry`, `getTelemetryHeaderForInline`, `getTelemetryHeaderForAutopost`, `buildPostData`, `processAutopostRes`
- `sensor_data` field abbreviations matching published Akamai BMP documentation: `s024 swrt wrt wre xof xot sjs_r ak_ bmint_ iks ift cTc hc la las pl pn dm tz ctry wdr av un sur`
