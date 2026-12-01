---
name: "SmartHealth — Unified Clinical & Patient Design System"
description: "RTL-first, multi-mode (Dark Default, Clean Light, High-Contrast Emergency) healthcare design system in natural Egyptian Colloquial Arabic for Patients, Doctors, Pharmacists, Paramedics, and System Admins."
---

## Overview

**SmartHealth (سمارت هيلث — هوية واحدة. ملف طبي واحد. منظومة صحية آمنة)** is a unified digital healthcare ecosystem connecting Patients, Doctors, Pharmacists, Emergency Paramedics, and System Admins across mobile, tablet, and desktop.

The visual language blends **Tactile Clinical Glassmorphism** with **High-Clarity Bento Architecture**: deep midnight surfaces (`#0B1120`) in Dark Mode (default) reduce eye strain during long clinical shifts and late-night patient checks, while Clean Light Mode (`#F8FAFC`) supports bright clinic environments, and High-Contrast Emergency Mode (`#000000` + `#FF1E42`) guarantees >= 7:1 WCAG AAA legibility for paramedics under ambulance stress.

- **Directionality:** Strict `dir="rtl"` (`lang="ar"`) primary layout across all screens, with inline `dir="ltr"` for clinical drug names, dosages, blood types (`O+`), National IDs, and medical codes.
- **Iconography:** Google Material Symbols Outlined (`material-symbols-outlined`) with uniform stroke and `dir="ltr"` wrapper alignment; never use emojis as UI icons.

## Colors

The palette anchors on **Electric Medical Blue (`#2563EB`)** and **Bio Cyan (`#06B6D4`)** for clinical trust and futuristic biometric intelligence, paired with **Emerald Verified Seal (`#10B981`)** for cryptographic prescription and identity verification, **Amber Moderate (`#F59E0B`)** for moderate drug interactions, and **Critical Red (`#EF4444`)** / **Emergency Neon (`#FF1E42`)** exclusively for allergies, red-flag alerts, and life-saving emergency states.

- **Never use color as the sole signal:** Every status, allergy, and alert pairs its semantic hue with a Material Symbol icon and explicit Egyptian Arabic label.
- **Mode Polarity:** Dark Mode is the default across Patient, Doctor, Pharmacist, and Admin portals; High-Contrast Emergency Mode (`emergency-canvas` `#000000` + `emergency-accent` `#FF1E42`) is reserved strictly for Paramedic ER screens and Red-Flag Urgent Takeover states.

```yaml
colors:
  electric-blue: "#2563EB"
  on-electric-blue: "#FFFFFF"
  bio-cyan: "#06B6D4"
  on-bio-cyan: "#001F26"
  emerald-verified: "#10B981"
  on-emerald-verified: "#002113"
  amber-moderate: "#F59E0B"
  on-amber-moderate: "#2A1700"
  critical-red: "#EF4444"
  on-critical-red: "#000000"
  emergency-canvas: "#000000"
  emergency-accent: "#FF1E42"
  on-emergency-accent: "#000000"
  emergency-text: "#FFFFFF"
  primary-container: "#002A78"
  on-primary-container: "#DBE1FF"
  secondary-container: "#003640"
  on-secondary-container: "#ACEDFF"
  verified-container: "#003824"
  on-verified-container: "#6FFBBE"
  warning-container: "#472A00"
  on-warning-container: "#FFDDB8"
  critical-container: "#68000A"
  on-critical-container: "#FFDAD7"
  light:
    primary: "#2563EB"
    on-primary: "#FFFFFF"
    secondary: "#00687A"
    on-secondary: "#FFFFFF"
    tertiary: "#006C49"
    on-tertiary: "#FFFFFF"
    error: "#B91A24"
    on-error: "#FFFFFF"
    surface: "#F8FAFC"
    surface-container-low: "#FFFFFF"
    surface-container: "#F1F5F9"
    surface-container-high: "#E2E8F0"
    on-surface: "#0F172A"
    on-surface-variant: "#475569"
    outline: "#CBD5E1"
    outline-variant: "#E2E8F0"
  dark:
    primary: "#2563EB"
    on-primary: "#FFFFFF"
    secondary: "#06B6D4"
    on-secondary: "#001F26"
    tertiary: "#10B981"
    on-tertiary: "#002113"
    error: "#B91A24"
    on-error: "#FFFFFF"
    surface: "#0B1120"
    surface-container-low: "#111827"
    surface-container: "#1E293B"
    surface-container-high: "#2C303D"
    on-surface: "#F8FAFC"
    on-surface-variant: "#94A3B8"
    outline: "#334155"
    outline-variant: "#1E293B"
```

## Typography

SmartHealth pairs **Cairo** for crisp, authoritative Arabic display and section headings, **IBM Plex Sans Arabic** for highly legible Egyptian Arabic body copy, clinical notes, and labels, and **Inter** (`tabular-nums`) for all clinical numbers, drug dosages, timestamps, blood types, and National IDs.

- **Arabic Line-Height Discipline:** Arabic diacritics and ascenders require generous line height (`1.45`–`1.6` for body, `1.25`–`1.35` for headings) to prevent vertical clipping.
- **Inline LTR Clinical Entities:** Wrap drug names (e.g., `Augmentin 1g`), blood types (`O+`), and codes (`RX-94821`) in `<span dir="ltr" class="font-mono tabular-nums inline-block">...</span>`.

```yaml
typography:
  display-lg:
    fontFamily: "Cairo"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 52px
    letterSpacing: 0px
  display-lg-mobile:
    fontFamily: "Cairo"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: 0px
  headline-lg:
    fontFamily: "Cairo"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Cairo"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: 0px
  headline-sm:
    fontFamily: "Cairo"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Cairo"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "IBM Plex Sans Arabic"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "IBM Plex Sans Arabic"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "IBM Plex Sans Arabic"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "IBM Plex Sans Arabic"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "IBM Plex Sans Arabic"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "IBM Plex Sans Arabic"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0px
  label-sm:
    fontFamily: "IBM Plex Sans Arabic"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0px
  mono-lg:
    fontFamily: "Inter"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  mono-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The system uses a strict **4px/8px grid** (`4, 8, 12, 16, 24, 32px`) across all breakpoints:

- **Desktop & Laptop (`1280px`–`1440px`):** Persistent collapsible **RTL Right Sidebar** (`264px` expanded) + Top Search/Profile Bar + 12-column Bento Grid with `24px` gutters.
- **Tablet (`768px`–`1024px`):** Adaptive 2-column Bento Grid with collapsible drawer navigation.
- **Mobile (`390px`):** Single-column fluid layout with `16px` page margins, Dynamic Island top safe-area clearance, minimum `48px` touch targets, and a floating glass bottom tab bar (`z-40`).

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  section: 48px
  page-mobile: 16px
  page-desktop: 24px
```

## Elevation & Depth

SmartHealth conveys hierarchy through **tonal surface layering** (`#0B1120` Canvas -> `#111827` Card Surface -> `#1E293B` Elevated Glass) paired with **subtle `1px` translucent borders** (`border-dark-outline/60` or `border-white/10`) and soft `backdrop-blur-md` on floating overlays, bottom tab bars, and 3D holographic cards.

- **3D Visual Depth Layers:**
  1. **3D Holographic Medical ID Card:** Tilted perspective glass card with subtle diagonal iridescent sheen, verified emerald shield, and giant blood-type badge.
  2. **3D Biometric Face Mesh Scanner:** Glowing cyan wireframe alignment ring with animated liveness cues.
  3. **3D Living AI Medical Orb:** Ambient translucent sphere shifting between Calm Blue (Idle), Bio Cyan Wave (Thinking), and Pulsing Red (Urgent Red-Flag).
  4. **3D Verified E-Prescription Seal:** Floating holographic doctor-signature seal (`موقّعة وموثّقة رقمياً`).

## Shapes

Generous, approachable clinical geometry balances friendly patient warmth with medical precision. Primary Bento cards use `16px`–`24px` radii, buttons and inputs use `12px`, and status pills use `full` (`9999px`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion reinforces **clinical clarity and continuity** without ever delaying urgent medical actions. Interactive buttons respond within `120ms`, cards and bottom sheets use spring-like deceleration (`280ms`), and Shared-Element transitions smoothly expand summary cards into full charts or e-prescriptions.

- **Restraint:** Animate `transform`, `opacity`, and `color` only; never animate layout geometry. Respect `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 280ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
  orb-pulse:
    duration: 2400ms
    delay: 0ms
    timingFunction: ease-in-out
```

## Voice & Content Strategy

- **Language & Tone:** 100% Natural **Egyptian Colloquial Arabic (العامية المصرية)** — warm, reassuring, direct, and crystal clear for patients, while concise and authoritative for clinicians. Never use stiff Classical Arabic (الفصحى الثقيلة) or generic English placeholders.
- **Examples:**
  - Greeting: `"أهلاً يا أحمد، طمّنا عليك النهارده"`
  - Primary CTA: `"احجز أو اسأل المساعد"` / `"تأكيد الصرف"` / `"امسح وش المريض فوراً"`
  - Verification Seal: `"روشتة أصلية وموثّقة رقمياً"`
  - Status Pills: `قيد الصرف`، `اتصرفت جزئياً`، `اتصرفت بالكامل`، `ملغية`، `أوفلاين — نسخة محفوظة`
  - Empty States: Clear illustration + friendly guidance (`"مفيش روشتات نشطة دلوقتي — لو كشفت عند دكتور هتظهر هنا تلقائياً"`).
- **Clinical Entities:** Keep drug names (`Augmentin 1g`, `Panadol Extra`), blood types (`O+`, `AB-`), and IDs (`#RX-2026-8419`) in clean LTR `Inter` `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Alert** → `@components/alert.html` — `alert-info`
- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`

## Do's and Don'ts

- **Do** set `dir="rtl"` and `lang="ar"` on `<html>` on every screen.
- **Do** use `min-h-screen` (never `h-screen` or `h-full`) on root layout wrappers and sidebars.
- **Do** pair every semantic color (Emerald, Amber, Critical Red) with an icon and Arabic text label.
- **Don't** use arbitrary hex colors or generic Tailwind colors (`bg-blue-500`, `text-gray-400`); use only tokens from `tailwind.config.js`.
- **Don't** render emojis as UI icons; use `material-symbols-outlined` with `dir="ltr"`.
- **Don't** clip or truncate Arabic headings; give labels room to breathe.
