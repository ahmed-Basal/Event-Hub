# DevMeet Egypt Logo Motion Specification

## Canvas & Timing
- **Dimensions:** `240 × 240` px (`viewBox="0 0 64 64"`), transparent background outside the rounded squircle (`#base`).
- **Frame rate:** `15` fps
- **Frame count:** `45` frames (`3.0 s` seamless loop)
- **Loop point:** Frame `0` (`t = 0.0 s`) equals the static master (`devmeet-logo.svg`) and the end of the `2.5–3.0 s` hold.
- **Reduced motion:** Serve `devmeet-logo-static.png` (Frame `0`) when `prefers-reduced-motion: reduce` is active.

## Layer Contracts

Let `pulse(t, a, b) = sin(π · (t − a) / (b − a))` for `t ∈ [a, b]`, else `0`.

| Layer ID | Property | Keyframe / Formula | Window | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `base` | Static | No motion | `0.0–3.0 s` | Gold gradient squircle stays anchored |
| `bracket-left` | `translateX` | `-3 · pulse(t, 0.5, 1.5)` | `0.5–1.5 s` | Breathes outward left and returns |
| `bracket-right` | `translateX` | `+3 · pulse(t, 0.5, 1.5)` | `0.5–1.5 s` | Breathes outward right and returns |
| `slash` | `rotate` | `8° · pulse(t, 0.6, 1.4)` around `(32, 32)` | `0.6–1.4 s` | Subtle code-slash tilt and return |
| `dot` | `scale` | `1 + 0.25 · pulse(t, 1.5, 2.3)` around `(50, 14)` | `1.5–2.3 s` | Notification dot pulse |
| `ripple` | `r`, `opacity` | `p = t − 1.5`: `r = 4.5 + 6p`, `opacity = 0.7 · (1 − p)`, stroke `#FF4655`, `stroke-width: 1.2`, `fill: none` | `1.5–2.5 s` | Absent outside `[1.5, 2.5]` |
| All | Hold | Static rest matching Frame `0` | `2.5–3.0 s` | Clean loop settle |
