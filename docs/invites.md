# Invitations (kit 1.0.48, their own mode 1.0.49, Dec 22)

umbrella sends one invitation for every app (its `server/invites.mjs`). An app sends none of its own. It learns who has been reached:

- `GET /api/app-people` gives a person `invited` (a date) once an email naming this app has reached them, and nothing before that. Nobody already on the list when this shipped has it, so an app keeps the dates it has.
- An app with an `invited_at` column passes `invites: true` to `peopleSync` and `umbrellaIdentity`. A row with no date takes umbrella's; a date is never changed or cleared. Two things the app must do:
  1. its `readRows` selects `invited_at` (without it every sync writes the date again);
  2. its `insertStep(u, when)` puts `u.invited` in a new row.
- Settings > People: on a person's page Sales Ops see where the invitation stands and Send invite, Send again or Send now. It shows only when umbrella's `/api/people` answers with `invite: { at, held, waiting }`; an older umbrella draws nothing.
- Settings > Email: umbrella's own emails (`/api/email`, `umbrella.emails`) are rows like any app's. The Invite switch is there, once. Since 1.0.49 `umbrella` also has `mode`, `redirect` and `note`, and is drawn as a card of its own before the apps': the invites' mode, apart from the morning email's. It is saved as `{ app: 'umbrella', emails: { invite: { mode, redirect } } }`; `mode` at the top of that request is the morning email's.
