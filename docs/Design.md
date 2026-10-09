# BHIS Design System Guide

This document outlines the official design system, colors, typography, and UI component standards for the Barangay Health Information System (BHIS). 

## 1. Color Palette

The BHIS uses a modern, slate/dark-gray themed color palette that ensures high contrast and a professional look. 

### Brand Colors
- **Primary:** `#1e293b` (Slate 800)
- **Primary Dark:** `#0f172a` (Slate 900)
- **Primary Light:** `#334155` (Slate 700)
- **Accent:** `#1a2538`
- **Accent Dark:** `#0e1420`

### Status & Feedback Colors
- **Success:** `#27ae60` (Green)
- **Warning:** `#f5a623` (Orange/Yellow)
- **Danger:** `#e74c6f` (Red/Pink)
- **Info:** `#1e293b` (Slate)

### Backgrounds
- **App Background:** `#eef5fb` (Light grayish-blue)
- **Card/Container:** `#ffffff` (White)
- **Card Hover:** `#f8fafc` (Slate 50)
- **Sidebar:** `#ffffff` (White)

### Text Colors
- **Text Primary:** `#1a2538` (Very dark slate)
- **Text Secondary:** `#5a6270` (Muted gray)
- **Text Muted:** `#7a8494` (Lighter gray)

---

## 2. Typography

The system utilizes Google Fonts for a clean and readable interface.
- **Base Font Size:** `16px` (1rem)
- **Body Text (`body`, `p`, `span`, `input`, `button`):** `'Inter', system-ui, sans-serif`
- **Headings (`h1` - `h5`):** `'Outfit', system-ui, sans-serif`

### Font Weights
- **Regular:** `400`
- **Medium:** `500`
- **Semi-Bold:** `600`
- **Bold:** `700`
- **Extra Bold:** `800` (Used for page headers and stats)

---

## 3. UI Metrics & Borders

- **Border Color:** `rgba(0, 0, 0, 0.08)`
- **Border Focus:** `rgba(30, 41, 59, 0.4)`
- **Sidebar Width:** `260px`

### Border Radii
- **Small (Inputs, Buttons, Badges):** `6px` (`--radius-sm`)
- **Medium (Icons, standard blocks):** `8px` (`--radius-md`)
- **Large (Cards, Tables):** `12px` (`--radius-lg`)
- **Extra Large (Modals, Login Card):** `16px` (`--radius-xl`)

### Shadows
- **Small:** `0 2px 8px rgba(0, 0, 0, 0.04)`
- **Medium:** `0 4px 12px rgba(0, 0, 0, 0.06)`
- **Large:** `0 8px 30px rgba(0, 0, 0, 0.08)` (Used for Modals and elevated cards)

---

## 4. Components

### Application Layout
- **App Shell:** Flexbox container holding the Sidebar and Main Content.
- **Sidebar:** Fixed at `260px` wide, white background, distinct branding block at the top, and user profile block at the bottom.
- **Main Content:** Pushed left by the sidebar width, smooth fade-in animations on load.

### Buttons
- **Primary:** Linear gradient from Primary to Primary-Light (`#1e293b` to `#334155`).
- **Accent:** Linear gradient for distinct actions.
- **Danger:** Pale red background (`rgba(231,76,111,0.12)`) with strong red text (`#e74c6f`).
- **Hover States:** Slight upward transform (`translateY(-1px)`) with drop shadow.

### Inputs & Forms
- **Style:** Subtle transparent background (`rgba(255,255,255,0.04)`) with borders.
- **Focus:** Strong border color changes and a subtle halo box-shadow (`box-shadow: 0 0 0 3px rgba(13,115,119,0.14)`).
- **Select Dropdowns:** Options use a white background (`#ffffff`) with dark text to avoid browser-default blue highlight clashes. Hover/Checked states use a clean slate-gray tint (`#e2e8f0`) with an inset box-shadow trick to override system styles.

### Stats Cards
- Clean white cards with `12px` border radius.
- Includes a decorative absolute-positioned circle (`opacity: 0.07`) in the top-right corner to add subtle texture (Glassmorphism hint).
- Icons sit inside colored blocks with matching tinted backgrounds.

### Data Tables
- Wrapped in a card-like container with a unified header (search + filters) and footer (pagination).
- Table headers use uppercase, tracking (`letter-spacing: 0.07em`), and muted colors.
- Interactive hover effects on table rows.
- Dynamic row coloring (e.g., `row-overdue` or `row-highrisk` gets subtle red or yellow tints).

### Modals
- **Overlay:** Black with `0.72` opacity and a `backdrop-filter: blur(5px)`.
- **Dialog:** Max-width of `560px` (standard), uses the largest border-radius (`16px`) and largest shadow. Smooth entrance animations (`modalIn`).

### Badges
Used for statuses and roles:
- High contrast tinted background + bold text (e.g., Active uses `#2ecc71` text on a pale green background).
- Fully rounded (`border-radius: 100px`).

---

## 5. CSS Architecture
The design tokens are managed centrally in `public/style.css` via CSS Custom Properties (`:root`). Any design modifications should strictly target these variables first to ensure site-wide consistency.
