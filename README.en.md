# Table Equipment Manager

[한국어](README.md) | **English**

A single-PC desktop program that records registration, seals, moves, repairs and placement of casino table equipment (card shoes and shufflers).
Built with Electron + React (Vite) + SQLite (better-sqlite3).

- **Download**: get the portable executable (`TableEquip-1.3.0-portable.exe`) from [Releases](https://github.com/littlemadoros/Table-Equipment-OOS/releases) and run it. No installation or internet connection is needed.
- **User manual**: [한국어](docs/사용설명서.md) | [English](docs/user-manual.en.md)
- **Language**: Korean and English. Switch at the top right of the login screen or in Settings › Language.

## Build from source

Install and build once on a PC with internet access. The resulting executable runs offline on closed-network PCs.

```bash
npm install          # install dependencies (rebuilds better-sqlite3 for Electron)
npm run dev          # development mode (Vite + Electron)
npm run dist         # Windows installer and portable exe → release/
npx electron-builder --win portable --x64   # portable exe only
npm test             # tests for business rules and data conversion
```

- Requires Node.js 20 or later.
- If better-sqlite3 fails to build during `npm install`, install Visual Studio Build Tools (Desktop development with C++) and run it again.
- The font (IBM Plex Sans KR) is bundled, so screens look the same on closed networks.

The first login is **admin / admin**. You must set a new password right after logging in.

## Screens

| Menu | Contents |
|---|---|
| Registration | Equipment tab (manufacturer, model, asset ID, serial No., intake date, seal No., seal date, notes), Equipment types tab (two levels, e.g. Shoe › Angel Shoe / B Shoe, Shuffler), Seals tab (seal/reissue, release approval, seal history) |
| Movements | Register and review moves between tables, the warehouse and the repair room |
| Repairs | Received → In progress → Done board, with assignee, vendor and cost |
| Floor Plan | Table positions per floor and the equipment installed on each; administrators drag tables to edit the layout |
| Reports | Equipment status, Seal status, Gaming Equipment Movement Log, Card Shuffler & Electronic Shoe Fault Log, Equipment history card, Disposed equipment. Print, PDF, Excel (CSV) |
| Settings | Users (ID, name, department, role), locations (tables, warehouse, repair room), backup & restore, change log, language (한국어, English) |

## Business rules

- **Tables are not managed.** They are only places (locations) where equipment is installed.
- **Unsealed equipment cannot be placed on a table.** A table cannot be chosen as the destination on the move form.
- **Only administrators can record a seal release, and only after ticking the casino-regulator approval box.** Equipment on a table cannot have its seal released.
- A new seal on equipment whose seal was released is recorded as a **reissued seal**. The first seal is recorded as a **first seal**.
- Seal numbers cannot be changed on the equipment form, only on the Seals tab, so every change stays in the history.
- **Repairs do not affect seals.** Receiving a repair moves the equipment to the repair room as In repair; completing it returns it to the warehouse as Stored. Move records are created automatically.
- **Faults fixed at the table are registered as on-site fixes.** The equipment does not move, and the fix goes into the fault log only.
- A shoe and a shuffler can share a table. When moving equipment to an occupied table, only units of the same type are ticked for replacement.
- Asset IDs are filled in automatically with the next number for the type code (SU, SH). Subtypes use the parent's code.
- Accounts lock after 5 wrong passwords in a row. Administrators can unlock them or reset the password (to the user ID).
- Equipment types, locations, users, backups and disposal are administrator-only.
- **A seal number can be used only once.** It cannot be registered again on another unit, or on the same unit after a release. Serial numbers cannot repeat within one manufacturer.
- Times in the future, times before the unit's last move, and completion times before the fault are rejected.
- **Past records keep the values they were recorded with.** Changing an asset ID, location name or a user's department later does not alter earlier reports.
- Administrators can cancel a mistaken move or repair, and correct a completed repair or a mistyped seal number, by giving a reason. The original values stay in the change log, which cannot be deleted in the program.

## Report forms

- **Gaming Equipment Movement Log** (게임기구 변동 내역): date/time, unique No. (asset ID), model, previous location, new location, reason for move, remarks
- **Card Shuffler & Electronic Shoe Fault Log** (카드셔플기 및 전자슈 장애일지): occurred at, equipment type, asset No. (asset ID), seal No., fault, action taken, assignee (department, name, signature). The signature column is printed blank and signed by hand. Department and name come from the user record.

When the language is Korean, reports print with their Korean titles and column names. Names, notes and fault descriptions you typed are printed as entered.

## Data and backup

- Database: `%APPDATA%\테이블 장비 관리\table-equipment.db`
- Every time the program closes, it backs up to the backup folder (default `Documents\TableEquip\backup`) and keeps the latest 30.
- Restoring backs up the current data once more before replacing it.
- Data from earlier versions is converted automatically the first time the new version runs. The original is kept in the same folder as `table-equipment.db.before-v1.3-…`.

## Folder structure

```
electron/
  main.cjs      window, login session, IPC, backup/restore, PDF/CSV export
  messages.cjs  English versions of error messages
  preload.cjs   window.api.call(method, ...args)
  db.cjs        SQLite schema, initial data, business rules
src/
  App.jsx       menu and screen switching, password change
  ui.jsx        icons, toasts, modals, shared hooks, language switch
  i18n.js       UI language (Korean text is the key; English comes from i18n.en.js)
  styles.css    design tokens, screen and print styles
  pages/        Login, FloorPlan, Register, Moves, Repairs, Reports, Settings
test/
  rules.test.cjs  tests for business rules, cancel/correct and data conversion
```

## License

Released under the [Mozilla Public License 2.0](LICENSE). If you distribute modified source files, you must publish the source of those files under the same license; combining them with other files is unrestricted.

---

Made by TheFineSoft · Planned by Littlemadoros · Contact: [littlemadoros@makerjeju.com](mailto:littlemadoros@makerjeju.com)
