# SyncFlow UI/UX redesign: implementation plan

Status: **plan only, nothing has been changed yet.** It needs your approval before any build.
Scope: visual and layout redesign of every screen. No payment, wallet, contract, Circle, or network logic changes.

---

## 1. What the two reference images show

**Desktop (dark, 1344 wide):** fixed left sidebar (logo + "v1.2.0 Beta", 7 nav items each with a title and a small subtitle, connection status and wallet card with Disconnect at the bottom). Top bar with page title and "Overview" line, an "Arc Testnet" pill, a search box, a wallet pill, a bell, and an avatar. Content is a 12-column card grid: balance card with five quick-action tiles (Send, Receive, Split, Scan, Swap), a Send USDC form card, a large "Balance & Volume History" area chart (1D / 1W / 1M / 3M / 1Y tabs, y-axis, hover dot) with Total Volume and Transactions tiles, a Recent Activity list with status chips, and an Arc Testnet Status card (Network, Gas, Block).

**Mobile (light):** logo and wallet pill at the top, a large soft-gradient balance card with a green "Connected . Arc Testnet" chip, five quick-action tiles (the active one is a dark navy tile with a blue glow ring), a Send USDC form (recipient with scan button, amount with 25% / 50% / Max chips, blue-to-teal gradient button), two compact cards (Activity & History sparkline, Recent Activity), an Arc Testnet Status card, and a 5-item bottom bar (Home, Transfer, Assets, History, Settings).

Both share: rounded 20-24px cards, 1px soft borders, big bold tabular numerals, uppercase small labels, and one blue-to-teal gradient used for primary buttons, chart fills and highlights.

---

## 2. Design tokens (approximate values read from the images)

All colors become CSS variables set in `src/index.css` under `:root` (light) and `[data-theme="dark"]`. Tailwind is mapped to them so components never hard-code a color.

| Token | Light | Dark |
|---|---|---|
| App background | `#EEF3F9` with a faint blue/teal glow at the top | `#0A1326` to `#08101F` vertical gradient |
| Sidebar | white | `#0B1426` |
| Card | `#FFFFFF` | `#0F1C36` |
| Card border | `#E3E9F2` | `rgba(120,160,255,0.10)` |
| Card shadow | `0 8px 24px -12px rgba(15,32,55,.14)` | `0 12px 32px -16px rgba(0,0,0,.6)` |
| Primary text | `#0F2037` | `#FFFFFF` |
| Secondary text | `#6B7A90` | `#9FB0C8` |
| Accent blue | `#2F6DF6` | `#2F7BFF` |
| Accent teal | `#14C8A5` | `#19D3B0` |
| Primary gradient | `90deg #2F6DF6 to #1FD6A3` | same |
| Success / warning / danger | `#1A8047` / `#9A6200` / `#BA2B4C` | `#22C58B` / `#F5B544` / `#F0566F` |
| Active quick-action tile | navy `#10244A` with blue glow ring | blue-tinted `#13294F` with blue ring |

Typography: switch UI text to Inter (400, 500, 600, 700) with tabular numerals for money, and keep JetBrains Mono for addresses and hashes. Labels are 11px uppercase with letter spacing. Balance is 40px (mobile) to 48px (desktop) bold.
Radius: cards 20px, inner fields 14px, buttons 14px, pills fully round.
The existing contrast checks (text on card, chip on card, gradient button text) will be computed for both themes and must reach WCAG AA.

---

## 3. Layout system

| Breakpoint | Navigation | Content |
|---|---|---|
| Desktop, 1024px and up | Fixed left sidebar, 264px | Top bar plus a 12-column card grid, content max 1280px |
| Tablet, 640 to 1023px | Collapsed icon rail (72px) with labels on hover and focus | 8-column grid, cards wrap to 2 columns |
| Mobile, under 640px | Bottom navigation bar with safe-area padding | Single column, cards stacked, 16px side padding |

Rules: no horizontal scroll at 320px, tap targets at least 44px, long addresses truncate in the middle, tables become stacked rows on mobile, charts use a responsive SVG viewBox.

---

## 4. Navigation and page map

Navigation stays state-driven as today (no URL router is added). Existing page names are kept so the assistant's "open gateway" style commands keep working.

| Sidebar item (desktop) | Bottom nav (mobile) | Shows | Existing code reused |
|---|---|---|---|
| Home / Dashboard | Home | Balance card, quick actions, Send form, volume chart, Recent Activity, Arc Testnet Status | `BalanceCard`, `SendPanel`, `History`, `useAnalyticsData`, new status card |
| Transfer / Send & Receive | Transfer | Send, Receive (QR), Scan, tabs | `SendPanel`, `ReceivePanel`, `QrScanner` |
| Split / Split Bills | in Home quick actions and Transfer tabs | Smart split form and review | `SplitPanel` |
| Activity / Transactions | in Home and More | Full transaction history | `History` |
| Analytics / History | in More | Totals, chart, top counterparties | `AnalyticsPage` |
| CCTP V2 Bridge | Bridge | Separate module, unchanged logic | `modules/cctp/*` |
| Circle Gateway | Gateway | Separate module, unchanged logic | `modules/gateway/*` |
| Network / Settings | More | Wallet details, network switch, gas and sponsorship status, theme toggle | `GasStatus`, `useArcNetwork`, new theme toggle |
| Assistant | More, plus a header button on all sizes | Same chat sheet | `Assistant` |

The mobile bottom bar has five slots: **Home, Transfer, Bridge, Gateway, More**. This differs from the reference (Home, Transfer, Assets, History, Settings) because SyncFlow must keep the two Circle modules as separate first-class pages. History moves to a Home quick action and the More sheet.

The sidebar footer shows the real connection state, the connected wallet, and a Disconnect button. The theme toggle (Sun / Moon) sits in the top bar on every size and in the More sheet on mobile.

---

## 5. Reference elements vs. real data (no mock values)

| Element in the reference | Plan |
|---|---|
| Balance "1,248.99 USDC" | Real on-chain balance (`useUsdcBalance`) |
| "= $1,248.99" fiat line | **Replaced** by "Test USDC, no real value". This is testnet. |
| "+2.4% past 24h" | Real: net transfers in the last 24h from loaded history divided by the balance 24h ago. Hidden if history is empty. |
| "Gas paid in USDC, instant settlement" | Kept as text (true on Arc) |
| Chart "Balance & Volume History" | Real, from the connected wallet's transfers. Balance line is rebuilt backwards from today's balance and the loaded transfers; volume is daily sent plus received. |
| Range tabs 1D / 1W / 1M / 3M / 1Y | **1D, 1W, 1M, All loaded.** The explorer feed holds the latest 300 transfers, so 3M and 1Y can't be real. A note shows how far back data goes. |
| Total Volume / Transactions tiles | Real, from `lib/analytics.ts` |
| Recent Activity with status chips | Real transfers plus local pending and failed entries (already in `History`) |
| Arc Testnet Status: Network, Gas, Block | Real: network health from RPC reachability and latest block age, estimated transfer fee from a live gas estimate, latest block number from RPC |
| Quick action "Swap" (labeled History) | **Removed.** Token swaps are out of scope. Replaced by **History**. |
| "Staking / Earn" card | **Omitted.** Staking is out of scope. |
| Search box, bell, avatar, "Alice / Bob / Contract" quick recipients | **Omitted.** These are new features. The scan button stays. |
| "Split Bills, New" badge, "v1.2.0 Beta" | Item kept as "Split"; no badge; no version string |
| Wallet pill with avatar | Real wallet connector icon and shortened address |

---

## 6. Components to redesign (existing files, edited in place)

No tracked file is renamed, moved, or deleted. `Header.tsx` is rewritten as the top bar.

| File | Work |
|---|---|
| `index.html` | Add pre-paint theme script, `color-scheme` meta, Inter font, themed boot screen |
| `src/index.css` | Token sets for both themes, card, field, button (gradient), chip, skeleton, scrollbar, no-transition-on-switch guard |
| `tailwind.config.js` | Map semantic colors to the CSS variables; `darkMode` on `[data-theme="dark"]` |
| `src/main.tsx` | Toaster theme follows the active theme (provider wrapping only) |
| `src/App.tsx` | Replace the tab strip with the app shell (sidebar, top bar, bottom nav); keep all state (`prefill`, `splitInit`, `bridgeInit`, scanner, assistant) and the assistant action routing |
| `src/components/Header.tsx` | Becomes the top bar: page title, network pill, wallet menu, theme toggle, assistant button |
| `src/components/BalanceCard.tsx` | Gradient hero card, quick-action tiles (Send, Receive, Split, Scan, History) |
| `src/components/SendPanel.tsx` | Reference form layout, 25% / 50% / Max chips (percentages of the real balance), gradient CTA |
| `src/components/ReceivePanel.tsx` | Card restyle; QR stays on a white tile in dark mode for reliable scanning |
| `src/components/SplitPanel.tsx` | Row cards, total summary, gradient CTA |
| `src/components/History.tsx` | Recent Activity rows with direction icons and status chips; full-page variant |
| `src/components/TxSheet.tsx`, `Sheet.tsx` | Themed modal and bottom sheet, softer scrim |
| `src/components/WalletModal.tsx`, `GateButton.tsx` | Themed wallet list and gated buttons |
| `src/components/QrScanner.tsx` | Themed frame and overlay |
| `src/components/Assistant.tsx` | Themed chat bubbles and composer |
| `src/components/AnalyticsPage.tsx` | Chart restyle (blue to teal gradient), tiles, lists |
| `src/components/GasStatus.tsx` | Themed table and status chips (content unchanged: Paymaster is not available on Arc Testnet and sponsorship is never faked) |
| `src/components/ErrorBoundary.tsx` | Themed error card |
| `src/modules/cctp/BridgePage.tsx, BridgeForm.tsx, BridgeHistory.tsx, NetworkSelect.tsx` | Class-name and layout changes only |
| `src/modules/gateway/GatewayPage.tsx, BalanceDashboard.tsx, ActionForms.tsx, WithdrawForm.tsx, GatewayHistory.tsx, fields.tsx` | Class-name and layout changes only |
| `README.md`, `AGENTS.md` | Document the theme system and shell |

**New files:** `src/components/shell/{Sidebar,BottomNav,MoreSheet,ThemeToggle}.tsx`, `src/hooks/useTheme.ts`, `src/components/charts/{AreaChart,Sparkline}.tsx` (hand-written SVG, no new dependency), `src/components/NetworkStatusCard.tsx`, `src/hooks/useNetworkStatus.ts` (read-only RPC calls), `src/components/ui/StatusChip.tsx`.

---

## 7. Logic that must not change

These files are not touched, except for imports if a component moves: `src/hooks/{useTxFlow,useArcNetwork,useUsdcBalance,useHistory,useAnalyticsData}.ts`, `src/lib/*` (chain, errors, format, paymentUri, txLog, assistant, analytics, syncflowAbi), `src/config.ts`, `src/onchain-*.ts`, `contracts/*`, and every non-component file under `src/modules/cctp` and `src/modules/gateway` (`config`, `circle`, `store`, `progress`, `use*`). The two Circle modules keep zero imports between them. Element ids used by tests (`#send-to`, `#send-amount`, `#cctp-amount`, `#assistant-input`) are preserved.

---

## 8. Theme architecture

- `data-theme="light|dark"` on `<html>`, stored in `localStorage` as `syncflow-theme`.
- A tiny inline script in `index.html` sets the attribute before first paint, so there is no white flash. First visit follows the system preference; the toggle then overrides it.
- `color-scheme` is set per theme so native inputs and scrollbars match.
- Switching sets the attribute only; a one-frame class disables CSS transitions so nothing animates or shifts. Layout is identical in both themes.
- The boot screen, error boundary, toasts and QR scanner overlay get theme tokens too.

---

## 9. Breaking-change and risk register

| # | Risk | Mitigation |
|---|---|---|
| 1 | About 60 hard-coded light-only classes (`bg-white`, `text-slate-300`, `hover:bg-black/5`, raw `rgba(...)`) in 20 files will look wrong in dark mode | Replace with semantic tokens; add a grep gate that fails if any remain |
| 2 | Navigation change could break assistant routing and prefill handoff (Send, Split, Bridge forms) | Keep `view` ids and `onAssistantAction`; re-run the assistant-to-form test |
| 3 | Home now shows the Send form inline while Transfer also has it | One `SendPanel` instance per route, shared state stays in `App` |
| 4 | WalletConnect (Reown) and Coinbase modals are third-party and cannot be fully restyled; the Reown modal theme is set when the app starts | Pass the saved theme at start; document that it applies after a reload |
| 5 | Chart ranges beyond the loaded 300 transfers would be misleading | Ranges limited to 1D, 1W, 1M, All loaded, with a data-span note |
| 6 | `backdrop-filter` blur on many cards is slow on phones | Drop blur on cards, keep it only on sheets |
| 7 | `background-attachment: fixed` janks on iOS | Use a fixed pseudo-element for the background glow |
| 8 | Fixed sidebar and bottom bar can overlap content or the iOS home indicator | Safe-area insets, content padding equal to bar height |
| 9 | Eight-network lists and long hashes can overflow at 320px | Truncate in the middle, stack rows, test at 320px |
| 10 | Inter adds a font request | Preconnect, `display=swap`, system fallback with matching metrics |
| 11 | Reference shows fake values (fiat, +2.4%, block, contacts, staking, swap) | Section 5 mapping; nothing is invented, and out-of-scope items are left out |
| 12 | Imported repository: tracked files must not be moved or deleted | Only in-place edits plus new files |

---

## 10. Implementation phases

1. **Foundation:** tokens, `useTheme`, pre-paint script, Tailwind mapping, buttons, cards, fields, chips. App still looks as before apart from color.
2. **Shell:** Sidebar, top bar, bottom nav, More sheet, theme toggle; wire `App.tsx` views and keep all state.
3. **Home:** balance hero and quick actions, Send form, volume chart, Recent Activity, status card.
4. **Transfer pages:** Send, Receive, Scan, Split, Activity page, sheets, wallet modal.
5. **Circle pages:** CCTP V2 Bridge and Circle Gateway restyle, tracking cards, gas status.
6. **Analytics and Assistant:** chart, tiles, chat sheet.
7. **Hardening:** grep gate for hard-coded colors, contrast report, overflow pass, README and AGENTS.

Each phase ends with `bun run check`. A production build runs at the end.

---

## 11. Verification plan

Checked at 1440x900 and 390x844 (plus 768x1024 for tablet) in light and dark: the four required modes.

- Automated: lint, type check, production build; a simulated-browser render of every page in all four modes with live data and zero console errors; token-pair contrast report; grep gate for leftover hard-coded colors; a check that `data-theme` is set before first paint and survives reload.
- Functional regression: assistant-to-form handoff, Send prefill from QR, Split review, bridge quote, Gateway balances and the withdrawal screen all still render real data.
- **Limit:** this sandbox has no real browser, so I cannot take pixel screenshots. I will first try to install a headless browser for screenshots; if that fails, I will tell you and give a short four-mode checklist for you to confirm in the preview. I will not claim visual parity without evidence.

---

## 12. Decisions for your approval

1. **Mobile bottom bar:** Home, Transfer, Bridge, Gateway, More (not the reference's Assets, History, Settings), so both Circle modules stay one tap away.
2. **Left out because they are out of scope or would be fake:** Swap, Staking / Earn, search box, notification bell, avatar, Alice / Bob quick contacts, fiat equivalent, version badge. Say if you want any of them.
3. **Chart ranges:** 1D, 1W, 1M, All loaded (no 3M or 1Y).
4. **Default theme:** system preference on first visit, then your choice.
5. **Font:** Inter replaces DM Sans and Space Grotesk.
