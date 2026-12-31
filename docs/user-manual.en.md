# Table Equipment Manager User Manual

[한국어](사용설명서.md) | **English**

A program for recording the registration, seals, moves, repairs and placement of casino table equipment (card shoes and shufflers) on a single PC.
This manual covers v1.3.0.

## Contents

1. [Installation and first run](#1-installation-and-first-run)
2. [Login and passwords](#2-login-and-passwords)
3. [Getting started](#3-getting-started)
4. [Registration](#4-registration)
5. [Movements](#5-movements)
6. [Repairs](#6-repairs)
7. [Floor Plan](#7-floor-plan)
8. [Reports](#8-reports)
9. [Settings](#9-settings)
10. [Business rules at a glance](#10-business-rules-at-a-glance)
11. [FAQ](#11-faq)

---

## 1. Installation and first run

### Portable executable

1. Download `TableEquip-1.3.0-portable.exe` from the [Releases](https://github.com/littlemadoros/Table-Equipment-OOS/releases) page.
2. Put it in any folder and double-click it. There is no installation step.
3. It needs no internet connection, so it works on closed-network PCs as is.

> The file is not code-signed, so Windows may show "Windows protected your PC" on first run. Click **More info → Run anyway**.

### Where data is stored

- Database: `%APPDATA%\테이블 장비 관리\table-equipment.db`
- Automatic backups: `Documents\TableEquip\backup` (can be changed in Settings)

Data is stored at the paths above, not next to the executable. Copying only the executable to another PC does not move the data; use [Backup & restore](#backup--restore) for that.

### Upgrading from an earlier version

1. Close the old program. It makes an automatic backup as it closes.
2. Run the new executable. Your data is converted automatically and you can carry on.
3. The original is kept next to the database as `table-equipment.db.before-v1.3-…`.

> Do not open the data with an earlier version after upgrading.
>
> Names and departments changed in v1.1 or earlier cannot be recovered. Old records take the values at the time of conversion and no longer change after that.

---

## 2. Login and passwords

- The first account is **user ID admin, password admin**.
- After the first login you must set a new password to continue. Four characters or more is enough.
- **Five wrong passwords in a row lock the account.** An administrator must click **Unlock** in Settings › Users before that user can log in again.
- To change your password, click your name at the bottom left.
- To log out, click the arrow button next to your name at the bottom left.
- Choose **한국어 / English** at the top right of the login screen to change the language.

### Roles

| Role | What they can do |
|---|---|
| Administrator | Everything: equipment types, locations, users, backup and restore, disposing of equipment, editing the floor plan layout, registering seal releases, canceling and correcting records, viewing the change log |
| Staff | Register and edit equipment, register seals (not releases), moves and repairs, print reports |

---

## 3. Getting started

Set things up in this order the first time.

1. **Add users** (Settings › Users): register the user ID, name and department of each person. Department and name are printed on the fault log.
2. **Check locations** (Settings › Locations): the warehouse, the repair room and 11 tables (BJ-01–06, BC-01–04, PK-01) are included. Rename or add tables to match your floor.
3. **Arrange the floor plan** (Floor Plan › Edit layout): drag tables to match the real layout.
4. **Check equipment types** (Registration › Equipment types): Shoe (Angel Shoe, B Shoe) and Shuffler are included.
5. **Register equipment** (Registration › Equipment): register your shoes and shufflers. New equipment starts in the warehouse as Stored.
6. **Place equipment on tables** (Movements): move sealed equipment to a table to install it.

---

## 4. Registration

### Equipment tab

Shows the equipment list and the registration form.

**Register new equipment**

1. Choose the **Equipment type** on the form at the right. The asset ID is filled in automatically (e.g. SH-001, SH-002… for shufflers). You can change it.
2. Enter the manufacturer, model, serial No. and intake date. The same serial No. cannot be registered twice for one manufacturer.
3. If the regulator's seal is already attached, enter the **seal No. and seal date**. If not, leave them blank and register the seal later on the Seals tab.
4. Add notes and click **Save equipment**.

**Edit equipment**

- Click a unit in the list to load it into the form, edit it, then click **Save equipment**.
- The seal No. and seal date cannot be changed here. They change only through a release or reissue on the Seals tab, so the history is kept.
- **View history** shows the unit's moves, repairs and seal events in time order.

**Dispose of equipment** (administrators)

- Load the unit, click **Dispose** and enter the reason. Disposal cannot be undone.
- Equipment on a table or in repair cannot be disposed of. Move it to the warehouse or complete the repair first.
- Disposed equipment is hidden from the list; choose "Disposed" in the status filter to see it.

**List features**

- Search by asset ID, serial No., seal No. or model.
- Filter by type, manufacturer or status.
- **Unsealed equipment is highlighted in yellow.**
- **Export to Excel** saves the current list as a CSV file.

### Equipment types tab

Equipment types have two levels, for example Shoe › Angel Shoe, Shoe › B Shoe, Shuffler.

- **Add type** creates a top-level type. It needs an **asset ID code** of 1–4 letters (e.g. SU, SH).
- **Add subtype** appears after selecting a top-level type. If its code is left blank, it uses the parent's code.
- Clearing **Active** only hides the type from the new-equipment list. Registered equipment is not affected.
- A type with registered equipment cannot be deleted.

### Seals tab

Seals are **issued and attached by the casino regulator**. The program records the result.

**Register seal / reissue**

1. Click a unit in the yellow box at the top, or choose an unsealed unit on the form.
2. The previous seal No. is shown automatically ("None (first seal)" the first time).
3. Enter the **New seal No.** and **Attached on** date, then click **Register seal**.
4. A unit's first seal is recorded as "First seal"; a seal attached after a release is recorded as "Reissued seal".

**Register release** (administrators)

1. Get the regulator's approval for the release first.
2. Choose the unit and enter the approval date, release date and reason.
3. The register button only works after ticking **The casino regulator has approved this release**.
4. After the release the unit is unsealed and cannot be placed on a table.

> Equipment installed on a table cannot have its seal released. Move it to the warehouse or repair room first.

**A seal number can be used only once.** If you enter a used number, the program names the unit it was used on and does not register it.

**Seal history** lists every first seal, release and reissued seal. Filter it by kind.

**Correct a seal** (administrators)

- If a number or date was **typed wrong**, click **Correct** in the seal history, fix it and give a reason.
- If the seal itself changed, do not correct it. Register a release and a reissue.
- If numbers registered earlier are duplicated, "Duplicate seal numbers" appears at the top. Check the actual seals and correct the wrong entry.

---

## 5. Movements

Records of shoes and shufflers moved between tables, the warehouse and the repair room.

**Register a move**

1. Choose the **Equipment**; **From** is filled in with its current location.
2. Choose **To**.
3. Choose the date/time and **Reason** (Install, Replace, Into repair, Back from repair, Stored, Other).
4. Add remarks if needed and click **Register move**.

**Placement limits**

- **Unsealed equipment** cannot have a table as its destination. Tables are marked "(not allowed)".
- **Equipment in repair** cannot be moved to a table either. Complete the repair first.

**Moving to an occupied table**

The equipment already on that table is listed. Ticked units go to the warehouse; unticked units stay on the table.

- Units of the **same type** (shoe and shoe, shuffler and shuffler) are treated as replacements and ticked in advance. An Angel Shoe and a B Shoe both count as shoes.
- Units of a **different type** (shoe and shuffler) are not ticked, so they share the table. Tick them yourself if needed.

**Move time**

- Times in the future or before the unit's last move are rejected. When entering moves late, register them in the order they happened.
- Equipment cannot be placed on a table earlier than its seal date.

**Cancel a move** (administrators)

1. Click **Cancel** in the movement history and enter a reason. The button appears only on a unit's **latest move**.
2. The unit returns to its previous location, along with any unit it replaced.
3. Canceled moves are left out of the Gaming Equipment Movement Log. Tick **Show canceled records** to see them with the reason.

Moves into and back from repair cannot be canceled here. Cancel the repair in Repairs.

**Movement history** can be filtered by period, type and reason, and saved with **Export to Excel**.

---

## 6. Repairs

Repairs **do not affect seals**. The board has three columns: Received → In progress → Done.

**Repairs in the repair room**

1. Click **Receive repair** and choose **Take to repair room**. You can also click **Receive repair** on the Floor Plan when viewing a unit.
2. Enter the equipment, time it occurred, assignee, fault and repair vendor.
3. The unit is **moved to the repair room automatically** and its status becomes **In repair**. Taking it off the table is recorded in the movement history.

**On-site fixes**

Use this for faults fixed at the table. They appear in the fault log like any other repair.

1. Click **Receive repair** and choose **On-site fix**.
2. Enter the equipment, time it occurred, assignee, fault, action taken and completion time, then click **Register on-site fix**.
3. It is recorded as completed right away. The equipment's location and status do not change, and no move is recorded.

If the fault could not be fixed on site, use **Take to repair room** instead.

**Progress and completion**

1. Click a card to open the details.
2. Enter the action taken, assignee, vendor and cost, then click **Save**.
3. When work starts, click **Mark in progress**.
4. When it is done, enter the action taken and click **Complete**. The unit **goes back to the warehouse as Stored**.
5. To install it on a table again, register a move.

**Cancel or correct a repair** (administrators)

- If a repair was registered by mistake, open the card, click **Cancel repair** and enter a reason. The unit returns to where it was and the repair is left out of the fault log.
- If an on-site fix was registered by mistake, open the card and click **Cancel on-site fix**. The equipment location does not change.
- A repair completed in the repair room cannot be canceled. Click **Correct details** to fix the fault, action taken, assignee, vendor or cost.

Changing the month at the top shows that month's received count, completed count and total repair cost. The Received and In progress columns always show every open repair regardless of the month.

---

## 7. Floor Plan

Shows which table each shoe and shuffler is installed on.

- Tables are **places where equipment is installed**, not managed items.
- Installed equipment is colored by type (Shuffler green, Angel Shoe brass, B Shoe blue).
- Tables without equipment are drawn with a dashed outline.
- Click a table to see the equipment details with its **seal No. and seal date**, and to receive a repair or register a move right away.
- Click **Repair room** or **Warehouse** at the top to jump to those screens.
- If there are several floors, switch floors at the top.

**Edit layout** (administrators)

1. Click **Edit layout**.
2. Drag tables to move them. Each drop is saved immediately.
3. Click **Finish editing** when done.

Add, rename or reshape tables in Settings › Locations.

---

## 8. Reports

Choose a report on the left and set the conditions to see a preview. Use the buttons at the top to **Print**, **Save as PDF** or **Save as Excel** (CSV). Printing and PDF use A4 landscape.

| Report | Printed title | Contents |
|---|---|---|
| Equipment status | Shoe and Shuffler Status | Units in use, in repair and stored by type, utilization, unsealed count |
| Seal status | Seal status | Seal No. and date for each unit, unsealed units first |
| Movement history | **Gaming Equipment Movement Log** | Date/time, unique No., model, previous location, new location, reason for move, remarks |
| Repair history | **Card Shuffler & Electronic Shoe Fault Log** | Occurred at, equipment type, asset No., seal No., fault, action taken, assignee (department, name, signature) |
| Equipment history card | Equipment history card | One unit's details and its full move, repair and seal record |
| Disposed equipment | Disposed Equipment List | Disposed units and the reasons |

- The unique No. and asset No. columns show the **asset ID**.
- The fault log's **signature column is printed blank**. The assignee signs it by hand after printing.
- Department and name in the fault log come from the user selected as the repair's assignee.
- **Past records print with the values they were recorded with.** Changing an asset ID, location name or department later does not alter them.
- Canceled moves and repairs do not appear in reports.
- When the language is Korean, the reports print with their Korean titles (게임기구 변동 내역, 카드셔플기 및 전자슈 장애일지).

---

## 9. Settings

### Users (administrators)

- **Add user**: enter the user ID, name, department and role. The first password is the same as the user ID and must be changed at first login.
- Click a user in the list to edit the name, department, role and Active setting. The user ID cannot be changed.
- **Unlock** releases an account locked after 5 wrong passwords.
- **Reset password** sets the password to the user ID. A new password must be set at the next login.
- For people who no longer use the program, clear **Active** instead of deleting them. Their name stays on past records.
- At least one administrator must be active. The last administrator cannot be changed to Staff.

### Locations (administrators)

- A location is a **Table**, **Warehouse** or **Repair Room**.
- Tables have a floor, zone and shape (blackjack half-moon, baccarat oval, poker large oval, roulette, rectangle). Zone names are shown on the floor plan.
- Locations with equipment or move records cannot be deleted or change kind. Move the equipment out first, then clear Active.
- At least one warehouse and one repair room must be active.

### Language

- Choose **한국어** or **English**. You can also switch at the top right of the login screen.
- The choice is saved on this PC and used the next time the program starts.
- Menus, buttons, messages, error messages, report titles and column names all change.
- Built-in names (Shoe, Angel Shoe, B Shoe, Shuffler, Warehouse, Repair Room, Main Floor and so on) are also shown in English. Names, notes and fault descriptions you typed appear as entered.

### Backup & restore

- The program **backs up automatically every time it closes** and keeps the latest 30.
- **Back up now** creates a backup file immediately.
- **Change folder** chooses where backups are saved. A USB drive or another disk is safer.
- **Choose backup file** (restore) returns the data to that backup. The current data is backed up once more before restoring, and you must log in again afterwards.
- If you pick a different kind of file or a damaged one, nothing is restored and your data stays as is. Backups made by v1.1 or earlier can be restored too.

### Change log (administrators)

- Shows **who changed what, when and how**: equipment edits, cancellations and corrections, disposals, changes to users, equipment types and locations, password resets and unlocks, and restores.
- Filter by period or search text, and save with **Export to Excel**.
- Entries cannot be edited or deleted in the program. Restoring also returns the change log to the backup's point in time, and adds one line recording the restore.

---

## 10. Business rules at a glance

| Rule | What the program does |
|---|---|
| Tables are not managed | Tables are only locations; equipment details and history are kept for shoes and shufflers |
| Unsealed equipment must not be placed on the gaming floor | A table cannot be chosen on the move form |
| Seals cannot be released without regulator approval | Only administrators can register a release, after ticking the approval box |
| A reissue must be registered after a release | Placement stays blocked until a new seal is registered |
| Repairs are unrelated to seals | Receiving or completing a repair does not change the seal |
| Equipment in repair is not placed | The repair must be completed before moving it to a table |
| Seal numbers never repeat | A number that has been used cannot be registered again |
| Past records do not change | Values are kept as recorded, and corrections go into the change log |

Equipment status changes like this.

| Situation | Location | Status |
|---|---|---|
| Newly registered | Warehouse | Stored |
| Moved to a table | Table | In use |
| Moved to the warehouse | Warehouse | Stored |
| Repair received (taken to repair room) | Repair Room | In repair |
| On-site fix | Unchanged | Unchanged |
| Repair completed | Warehouse | Stored |
| Disposed | Unchanged | Disposed |

---

## 11. FAQ

**I can't move equipment to a table.**
It is unsealed or in repair. Register its seal on the Seals tab or complete the repair.

**I entered the wrong seal number.**
An administrator clicks **Correct** in the seal history on the Seals tab, then enters the right number and a reason. The previous number stays in the change log.

**I forgot the administrator password.**
Log in with another administrator account and reset it. With only one administrator there is no way to recover it inside the program, so keep at least two administrator accounts.

**The Excel file looks garbled.**
Files are saved as CSV (UTF-8). Double-click them to open in Excel and Korean text displays correctly. In other programs, choose UTF-8 as the encoding.

**I want to move the data to another PC.**
Click **Back up now** on the old PC, copy the backup file to the new PC, and restore it with **Choose backup file** in Settings › Backup & restore.

---

Made by TheFineSoft · Planned by Littlemadoros · Contact: [littlemadoros@makerjeju.com](mailto:littlemadoros@makerjeju.com)
