# Fingerprinting Surfaces

This document catalogs every browser API and property probed by the script for device identification.

---

## Navigator

| Property | Notes |
|---|---|
| `userAgent` | Sanitized (pipe and quote chars stripped) before embedding in sensor_data |
| `userAgentData.brands` | Client Hints brand list |
| `userAgentData.architecture` | `x86`, `arm`, etc. |
| `userAgentData.bitness` | `"64"` |
| `userAgentData.model` | Device model (mobile) |
| `userAgentData.uaFullVersion` | Full Chromium version string |
| `hardwareConcurrency` | CPU logical core count |
| `deviceMemory` | RAM bucket (0.25–8 GB) |
| `languages` | `navigator.languages` array |
| `platform` | `Win32`, `MacIntel`, `Linux x86_64`, etc. |
| `plugins` / `mimeTypes` | Plugin count (length check) |
| `connection.effectiveType` | `"4g"`, `"3g"`, etc. |

---

## Canvas Fingerprint

Rendered to an offscreen `<canvas>` element. Operations observed:

- `fillText()` with emoji and mixed-script strings (expose font rendering differences)
- `fillRect()` / `arc()` with specific colors
- `getImageData()` — raw pixel extraction (4 bytes × W × H)
- `toDataURL('image/png')` — lossless PNG for hash input
- `measureText()` — font metrics (`calcFontMetrics`)

---

## WebGL Fingerprint

Requires `WEBGL_debug_renderer_info` extension:

| GL Constant | Typical Value |
|---|---|
| `UNMASKED_VENDOR_WEBGL` | `"Intel Inc."`, `"NVIDIA Corporation"`, `"Google Inc. (NVIDIA)"` |
| `UNMASKED_RENDERER_WEBGL` | `"Intel Iris OpenGL Engine"`, `"ANGLE (NVIDIA GeForce …)"` |

Also reads: `getParameter(VERSION)`, `getParameter(SHADING_LANGUAGE_VERSION)`, `getSupportedExtensions()` length.

---

## AudioContext Fingerprint (`synthesisSpeechHash`)

Uses `OfflineAudioContext` (sample rate 44100, length 4096):

1. Creates an `OscillatorNode` (type `triangle`, frequency 10000 Hz)
2. Connects through a `DynamicsCompressorNode`
3. Renders offline buffer
4. Reads `Float32Array` channel data
5. Accumulates values into a floating-point hash

The resulting hash is stable per hardware/driver combination but differs across GPU, CPU, and OS families.

---

## Screen & Environment

| Property | Notes |
|---|---|
| `screen.width` / `screen.height` | Physical screen dimensions |
| `screen.availWidth` / `screen.availHeight` | Available (minus taskbar) |
| `screen.colorDepth` | Typically 24 |
| `window.devicePixelRatio` | HiDPI ratio (1.0 / 1.5 / 2.0 …) |
| `window.innerWidth` / `window.innerHeight` | Viewport dimensions |
| `matchMedia('(orientation: landscape)')` | Screen orientation |
| `matchMedia('(pointer: coarse)')` | Touch vs. mouse indicator |
| `Intl.DateTimeFormat().resolvedOptions().timeZone` | IANA timezone string |

---

## API Presence Tests (Boolean Signals)

| API | Signal Name in sensor_data |
|---|---|
| `window.ApplePaySession` | `av` |
| `window.PublicKeyCredential` (WebAuthn) | `un` |
| `navigator.serviceWorker` | `sur` |
| `window.SharedWorker` | `wdr` |
| `window.Notification` | `pn` |
| `performance.memory.jsHeapSizeLimit` | `hc` |
| `navigator.getBattery()` | (async, contributes to `dm`) |
| `RTCPeerConnection` | `wre` |

---

## Behavioral Biometrics

All user interaction events are recorded with timestamps. The following event types are monitored:

| Event | Data Captured |
|---|---|
| `mousemove` | `(x, y, timestamp)` tuples |
| `mousedown` / `mouseup` | `(x, y, button, timestamp)` |
| `keydown` / `keyup` | `(keyCode, timestamp)` — **not key value** |
| `pointerdown` | `(x, y, pointerType, pressure, timestamp)` |
| `touchstart` / `touchmove` | `(touches[].clientX/Y, timestamp)` |
| `scroll` | `(scrollX, scrollY, timestamp)` |
| `devicemotion` | `(acceleration.x/y/z, timestamp)` |
| `deviceorientation` | `(alpha, beta, gamma, timestamp)` |
| `focus` / `blur` | tab-switch counter |

### `isTrusted` Enforcement

Every event is checked for `event.isTrusted`. Synthetic events dispatched by automation (`dispatchEvent()`) have `isTrusted = false`. The script maintains separate counters:

- `untrustedClickCount`
- `untrustedKeyDownCount`
- `untrustedInputCount`
- `missingTrustedEvents`

A high ratio of untrusted events is a strong bot signal.

---

## Form Field Monitoring

The script attaches `focus`/`blur`/`input` listeners to fields whose `name` or `id` matches a list of PII field names. It records **interaction metadata** (time-to-focus, focus duration, number of edits), not the field content itself.

Monitored field names:
`email`, `confirmEmail`, `password`, `confirmPassword`, `username`, `loginId`, `userId`, `firstName`, `lastName`, `phone`, `streetAddress`, `zip`
