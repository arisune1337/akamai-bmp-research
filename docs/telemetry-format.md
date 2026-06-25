# Telemetry Format: `sensor_data`

## Wire Format

```
3;0;1;0;{startTs};{fpHash};{metrics};{encryptedBehavior}
```

All fields are separated by semicolons. The format string is assembled by Program 4 (Blob 1) and posted via XHR or attached as the `x-acf-sensor-data` request header.

---

## Fields

### Fields 1–4: Version / Feature Flags

| Position | Value | Meaning |
|---|---|---|
| 1 | `3` | Format version |
| 2 | `0` | Feature flag (always `0` in observed samples) |
| 3 | `1` | Feature flag |
| 4 | `0` | Feature flag |

These are static in the analyzed version. Akamai likely uses them to gate field interpretation across script versions.

---

### Field 5: `startTs`

Session start timestamp in milliseconds since the Unix epoch. Set once when `bmak` initializes and held in `bmak.startTs`. Example: `4600631` (relative offset from some epoch anchor — note this is not a full Unix timestamp; BMP uses a compressed representation).

---

### Field 6: `fpHash`

`SHA-256(canvas_data ‖ webgl_vendor ‖ webgl_renderer ‖ audio_hash)` encoded as **base64**.

The SHA-256 implementation is fully embedded in the script (function `IRk()`):
- Round constants: `0x428a2f98`, `0x71374491`, … (standard SHA-256 K)
- IV: `0x6a09e667`, `0xbb67ae85`, … (standard SHA-256 H)
- ROTR helper: `jOk()`

---

### Field 7: `metrics`

Comma-separated device characteristic integers. Example: `17,1,0,0,4,124`

Observed abbreviations from the decoded string table:

| Abbreviation | Likely Meaning |
|---|---|
| `s024` | Screen width × height (encoded) |
| `swrt` | Screen width/height ratio |
| `wrt` | Window width/height |
| `wre` | WebRTC presence (0/1) |
| `xof` | X offset / scroll |
| `xot` | X offset total |
| `sjs_r` | Script JS result |
| `ak_` | Akamai internal tag |
| `bmint_` | BMP interaction count |
| `iks` | Input key strokes |
| `ift` | Input focus time |
| `cTc` | Click-to-complete |
| `hc` | Heap capacity present (0/1) |
| `la` | Languages array |
| `las` | Languages string |
| `pl` | Plugin count |
| `pn` | Notification permission |
| `dm` | Device memory |
| `tz` | Timezone offset |
| `ctry` | Country (from IP, server-side) |
| `wdr` | SharedWorker present (0/1) |
| `av` | ApplePay present (0/1) |
| `un` | WebAuthn present (0/1) |
| `sur` | ServiceWorker present (0/1) |

---

### Field 8: `encryptedBehavior`

Serialized behavioral event stream, encoded as:
1. Event tuples are serialized to a byte buffer
2. XOR-encoded using the embedded 256-bit key (`Qwea5Jiz/nWWT7GtBrFcT/iy3dI/F5UN9L+OEllZ+0A=`, base64)
3. Output encoded with the custom base62 alphabet: `a3cd9efghiYjklm7opqrs1uvwQxyBz2`

The event ordering within the buffer follows the permutation table in Blob 0.

---

## Transmission

### Mode A: Autopost (XHR)

Triggered on `<form>` submit events on checkout/payment pages.

```
POST /some-origin-path HTTP/1.1
Content-Type: application/x-www-form-urlencoded
Cookie: _abck=...; bm_sz=...
(credentials: include)

sensor_data=3%3B0%3B1%3B0%3B...
```

The endpoint path is read from the `_abck` cookie (`~`-delimited field 2). Function chain: `buildPostData` → `get_telemetry` → `sck` (XHR builder) → `processAutopostRes`.

### Mode B: Inline Header

For AJAX and fetch requests originating after initial page load:

```
x-acf-sensor-data: 3;0;1;0;...
```

Function: `getTelemetryHeaderForInline`. The header is injected into the request before it leaves the browser.

---

## `_abck` Cookie Structure

```
~{score}~{endpoint}~{flags}~{timestamp}~{nonce}~
```

Fields separated by `~`. Field 0 = numeric bot score (higher = more suspicious). Field 2 = autopost endpoint path. The script reads this cookie via `Iwk()` which scans `document.cookie` for the `~` delimiter.
