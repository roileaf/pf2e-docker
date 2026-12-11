# Changelog

## Unreleased

- The Inventory tab shows everything carried, by where it is: held, worn, consumables, carried, each container, dropped. Click an item to hold, wear, stow or drop it (right-click a consumable, as a click uses it); on your turn in a fight that takes its actions. Invest with the gem, type a quantity, and see coins, Bulk and invested items on top.
- A weapon on the bar shows its next attack's bonus and the roll needed, and a click or its number key rolls it. Right-click lists the other attacks.
- Right-click on any slot opens a menu with "Remove from the bar" instead of emptying it at once.
- The roll needed is coloured by its odds: green for 11+ or lower, amber for 12+ to 16+, red for 17+ and up.
- The dice tray no longer covers End turn: it stands above the dock while both are in the same corner.
- The condition picker shows what the creature has, with − and + beside it, and stays open while you change several.
- Type hit points as you would say them: 12 is damage, +12 heals, =40 sets. It now also works for a character with no token on the scene.
- The dock works by keyboard: Alt+D goes to it, Tab moves, Enter or Space clicks, Escape leaves. Menus take the arrow keys.
- Folded, the dock shows wounded and doomed.
- Long names are split with a hyphen or end in "…" instead of breaking anywhere.
- Menus, the hover card, search, the hit point box and the dice tray use the dock's own colours and larger text.
- The tracker and party frames no longer jump when you drag them after making them bigger or smaller.

## 0.2.2

- The GM can set the time: click it on the clock, type one such as 14:30 or 2:30 pm, and press Enter. It goes forward to the next such time.

## 0.2.1

- Folded, the dock is quieter while others act: reactions are small pictures with their names on hover. Folded or open, it no longer says whose turn it is while the initiative tracker does.
- A picture that can't be loaded shows an icon instead of a broken image.
- The clock no longer covers the effect icons beside the sidebar.

## 0.2.0

The first release you can install.

### Dock

- The bar: ten slots for strikes, spells, actions, items and macros, with number keys 1–0. A strike's slot asks which attack of the turn it is and marks the next one.
- Tabs fill the width, with group names beside their tiles. A strike has its attacks and damage right under its name, and a skill has its actions right beside its bonus. While exploring, the basic actions fold behind one button. With PF2e Combater, Delay and Ready are only in the menu beside End turn. They run from what a turn needs most to what is for outside a fight, and Spells shows only for characters with spellcasting. New tabs: Exploration (one activity at a time), and Macros, which takes the place of Foundry's macro bar.
- Click the hit points to deal damage or heal, with a damage type for weaknesses and resistances.
- Weapon buttons: draw, sheathe, drop, grip, reload, ammunition, versatile damage and thrown uses. A shield panel with raise, hardness and hit points.
- Conditions can have a duration. Effects stand beside them.
- Editable hero points and spell slots, Rest for the Night, and a recovery check that applies its result.
- Recall Knowledge is one button: one secret roll, with its result for every skill and lore sent to the GM.
- Actions that roll one of several skills (Aid, Escape) ask which one, the best first. Administer First Aid asks whether to stabilize or stop bleeding.
- Strikes and spells show their range and are dimmed when a target is out of reach.
- Full details on hover, and Ctrl+K to search everything.
- Folds to one line while others act.

### Action tracker

- Runs during encounters only, and warns instead of blocking.
- On someone else's turn, what you use takes your reaction.
- Spell attacks and attack skill actions count toward the multiple attack penalty.

### Around the map

- Initiative tracker: whoever acts now comes first, with health, conditions, targets and numbers for creatures of the same name. Players see their own creature in gold, words only for those who are hurt, and numbers for creatures whose name they do not know. The GM runs the encounter from it, and each player ends their own turn.
- Creature card: distance, off-guard, cover, the roll that hits, and defenses with "?" for what you haven't learned. For someone dying, when they die and the recovery DC, with First Aid and the recovery check.
- Hover tag above tokens, party frames, clock and dice tray.
- All of them follow the system's name visibility setting and can be moved by dragging.

### For GMs

- Encounter difficulty and XP, secret checks for the whole party, and buttons that pass time.
- An NPC's numbers graded for its level, with PF2e See Simple Scale Statistics.

### Other modules

- PF2e Combater: what works from where you stand, the planned turn, Auto-fill, Delay and Ready, learned intel, Recall Knowledge with its question and the GM's ruling, and one shared count of actions. Needs PF2e Combater 3.6.0.
- PF2e Visioner, PF2e Guarder, Range Finder and PF2e Dailies.

## 0.1.0

- First version, never released: the dock with hero column, action tracker in PF2e action glyphs, multiple attack penalty, conditions, and Strikes, Actions, Spells, Skills and Inventory tabs.
