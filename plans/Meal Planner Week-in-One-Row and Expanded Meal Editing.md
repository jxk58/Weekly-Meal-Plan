# Meal Planner: Week-in-One-Row and Expanded Meal Editing

## Summary

Two changes to the Meals page: show the whole week in one row, and enlarge the day and form being edited. The goal is a week that scans at a glance and an edit form that is comfortable to use.

## Problem

- **The week is hard to scan.** Day cards wrap into two rows, and meals of the same type don't line up across days.

![Meal Interface](../reference-images/draft1-meal_interface.png)

- **Editing is cramped.** The form opens inside one narrow day card, so long meal names are cut off, the notes box is small, and the card stretches down the page.

![Editing Meals](../reference-images/draft1-editing_meals.png)

## Proposal

**Week in one row**

- All seven days (Mon to Sun) sit in one row, with breakfast, lunch, and dinner aligned across days.
- Today gets a green outline and a "Today" tag.
- Below a minimum column width, the row scrolls sideways instead of wrapping.

![Meal Interface](../reference-images/draft1-suggest_meal_interface.png)

**Expanded edit state**

- The selected day widens to about 2.6 times the others and shows an "Editing lunch" tag. Other days shrink and dim slightly but stay visible.
- The form is larger: labeled fields, 48px inputs, and a tall notes box, so full values are visible.
- **Save** is the primary button, **Cancel** is secondary, and **Delete meal** sits at the far right, away from Save.

![Editing Meals](../reference-images/draft1-suggest_editing_meals.png)

## Requirements

**Must have**

- Meals shows Mon to Sun in one row on desktop, with meal slots aligned.
- Edit or + Add expands that day and opens the form in the right meal slot.
- Fields show full values; long names wrap or the field grows.
- Only one edit is open at a time. Switching meals, changing weeks, or leaving the page warns about unsaved changes.
- Narrow windows scroll horizontally.

**Should have**

- Today is marked on the current week.
- Keyboard support: Tab follows the form top to bottom, Enter saves, Escape cancels.

**Could have**

- Animated expand and collapse that respects reduced-motion settings.

## Acceptance criteria

- At desktop width, Meals shows seven day cards in one row with aligned slots.
- Selecting Edit on Tuesday's lunch widens Tuesday, shows "Editing lunch", and opens the form pre-filled.
- Save updates the meal and collapses the day. Cancel collapses it and saves nothing.
- Delete meal asks for confirmation before removing (to validate with design and engineering).

## Risks and open questions

**Risks:** seven columns plus an expanded day may feel tight on laptops, and the layout shift when a day expands could feel jumpy. This may also affect UI on mobile.

**Open questions**

1. Should the expanded day squeeze the other columns (current design) or open as a centered panel?
2. What is the minimum supported width, and what do tablets and phones see?

## Next steps

1. Resolve open questions in design review.
2. Engineering estimate and technical review.
3. Build behind a feature flag and test with a small group.
4. Release after feedback.
