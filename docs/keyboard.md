# Keyboard Access

A reader can move through a report and use its controls without a pointer. Nothing here needs configuration: the keys below work in every report, and none of them changes the data. The focused control is outlined in the theme's primary color (`--dl2-primary`).

**Tab** and **Shift+Tab** move between controls in page order: the page tabs, then each visual's controls (search box, toolbar buttons, column headers, rows that open details, pagination), links and modal buttons.

## Keys by control

| Control | Keys |
|---------|------|
| **Page tabs** and the [tabs visual](visuals/tabs.md) | The strip is one Tab stop, on the active tab. **←** / **→** show the previous or next tab (wrapping at the ends); **Home** / **End** show the first or last. |
| **Table and checklist column headers** | **Enter** or **Space** sorts, cycling ascending → descending → no sort. Hold **Shift** to add the column to a multi-sort. **Shift+F10** (or the Menu key) opens the header menu. |
| **Table group rows** | **Enter** or **Space** expands or collapses the group. |
| **Rows that open details** (`rowModal` / `rowModalId`) | **Enter** or **Space** opens the row's details. Rows are Tab stops only when one of those properties is set. |
| **Menus** (header and cell menus, the **Columns** menu, the chart export menu) | **↓** / **↑** move between items, skipping disabled ones and wrapping at the ends; **Home** / **End** jump to the first or last. **Enter** or **Space** runs the item. **Esc** or **Tab** closes the menu. Focus returns to where it was. |
| **Modals** | **Esc** closes the modal. **Tab** stays inside it. Focus returns to the control that opened it. |
| **Calendar** | Toolbar buttons are ordinary buttons. A **day number** (month view) or a **day header** (week view) opens that day with **Enter** or **Space**. An event that opens details (`rowModal` / `rowModalId`) is a Tab stop: focusing it shows its tooltip, and **Enter** or **Space** opens the details. |
| **Expand icon** (`modalId`) | Hidden until its element is hovered, but shown as soon as focus is on or inside the element, and always shown on touch screens. **Enter** opens the modal. |

A menu opened from the keyboard starts with its first item highlighted. One opened with the pointer starts with none, and the arrow keys pick up from there.

## For screen readers

- Page tabs and the tabs visual are a `tablist` of `tab`s, each pointing at its `tabpanel`.
- Sortable headers carry `aria-sort`. In a multi-sort it reports the first sort column.
- Group rows carry `aria-expanded`; checklist status chips and the calendar's view switcher carry `aria-pressed`.
- Menus are `menu`s of `menuitem`s (`menuitemcheckbox` for entries with a check mark).
- A modal is a `dialog` with `aria-modal`, named by its title. Its close button is labelled "Close".
- Each chart is one image named by its `title` (or the chart type when there is none). The values behind it are not exposed to a screen reader; put a [table](visuals/table.md) of the same dataset beside a chart when readers need them.

## What the keyboard does not reach

- **Chart tooltips.** The per-point tooltip of a chart appears on pointer hover only.
- **Chart export.** The Export PNG / Export SVG menu opens with a right-click on the chart; charts are not Tab stops. Once open, the menu takes the keys above.
- **Cell menus.** The right-click menu of a table or checklist body cell (Copy cell, Copy row) has no keyboard route, because cells are not Tab stops. **Open details** is on the row (**Enter**), and **Export** is a toolbar button.
- **Calendar events without details.** An event is a Tab stop only when it opens details; without `rowModal` / `rowModalId` its tooltip is pointer-only.

## Trying it

`test-keyboard.html` in the repo root has one of each control. `npm run test:keyboard` drives that page in headless Chrome with the keyboard and fails if a control cannot be reached or used.

## Related

- [Modals](modals.md) — how modals open and close
- [Table](visuals/table.md), [Checklist](visuals/checklist.md), [Calendar](visuals/calendar.md), [Tabs](visuals/tabs.md)
- [Theming](theming.md) — `--dl2-primary` colors the focus outline
