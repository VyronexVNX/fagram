# Live account settings and profile updates

## What will change
- Save the appearance and desktop-alert choices, restore them on app open, and synchronize changes to other open Fagram tabs. The storage scope will follow the user's answer about device-wide versus same-device preferences.
- Fetch the signed-in Telegram account's full details and profile photo for the profile page.
- Listen for Telegram profile/photo update events on the existing real-time connection, refresh the account details, and update the profile across open Fagram sessions without a page refresh.
- Keep the existing sign-out behavior and validate the affected account views on desktop and mobile, including light and dark themes.

## Technical details
- Reuse the existing Telegram WebSocket and authenticated Telegram actions for profile updates; do not expose session tokens or profile data to other accounts.
- For cross-device saved preferences, use a securely scoped account store only if a durable Fagram account identity exists; otherwise report the limitation rather than associating records by an unverified identifier.
