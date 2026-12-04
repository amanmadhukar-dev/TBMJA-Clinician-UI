# CLAUDE.md

Clinical Specialist UI (TBMJA PRD) - Angular 20 app (standalone components, signals, Tailwind v4). See README.md for architecture and PRD assumptions.

## Commands
- `npm start` (port 4200; talks to the real APIs in `src/environments/`, there is no mock backend) · `npm test` · `npm run lint` · `npm run build` · `npm run format`
- Use Node 22 (`nvm use`). Node 25 is not supported by Angular 20.

## Conventions
- Standalone components only, `ChangeDetectionStrategy.OnPush`, signals for state, `inject()` over constructor DI.
- Feature code in `src/app/features/<feature>`, cross-cutting in `core/`, reusable UI in `shared/`.
- Style with Tailwind utilities + theme tokens (`bg-primary`, `text-muted-foreground`, ...). Never hardcode hex. Tokens live in `src/tailwind.css` (copied from MMU-UI).
- **Do not re-implement shared UI.** Buttons, inputs, selects, radios, checkboxes, forms, dialogs, loader, toast, toggle-group come from the `Common-UI` submodule (`Common-UI/v2/ui/*`, `z-*` components); session storage from `Common-UI/v2/registrar/services/session-storage.service`. Only build app-specific components. Never edit files under `Common-UI/` - fix them upstream.
- After cloning: `git submodule update --init` (pinned to the same commit as MMU-UI).
- User-facing dialogs go through `ConfirmationService`; transient feedback through `toast` (ngx-sonner); failed API calls already show the server's message in an error popup (`errorInterceptor` + `ErrorDialogService`) - don't double-handle them; opt a background call out with `SKIP_ERROR_DIALOG`.
- API calls return one of two envelopes - Common-API `{statusCode, data, errorMessage}` or Clinical Assessment API `{success, message, data}`; unwrap in the feature service (`unwrap`).
- Where a case goes after Submit is decided by the backend (returned `status`); don't re-implement routing rules in the UI. Test results and the clinical summary are read-only; the specialist's input is a separate AssessmentRecord.
- **No mock data in the app**: no fake backend, seed cases, demo logins or sample DICOM files. Unit tests build their own fixtures (`src/app/testing/case-fixtures.ts`).
- Only `cornerstone-engine.service.ts` and `viewer-tools.ts` may import `@cornerstonejs/*`.
- Prettier (single quotes, 80 cols) and ESLint are enforced; run `npm run format && npm run lint`.
- Don't remove the Cornerstone build workarounds (codec patch script, `decode.worker.ts`) - see README.
