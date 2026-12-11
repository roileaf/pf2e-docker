# PF2e Docker

A HUD for Pathfinder Second Edition in Foundry VTT v14. One dock at the bottom of the screen holds everything you need on your turn. Around the map are an initiative tracker, a card for each creature, party frames, a clock and a dice tray.

## Install

In Foundry, open **Add-on Modules → Install Module** and paste this into **Manifest URL**:

```
https://raw.githubusercontent.com/roileaf/pf2e-docker/main/module.json
```

Needs Foundry VTT v14 and the PF2e system 8.5 or newer.

## The dock

The dock follows the first token you control and own. Players with no token selected see their assigned character.

- **Hero column:** portrait with an HP ring, AC, Perception, speed and saves that roll. Click the hit points to deal damage or heal, with a damage type for weaknesses and resistances. While dying, it has the recovery check.
- **Action tracker:** during encounters, your actions and reaction in the PF2e glyphs. Using something from the dock spends its cost; on someone else's turn it takes your reaction. Slowed, stunned and quickened are counted. An eidolon shares its summoner's actions; companions and familiars have two of their own in their master's turn. Going past what you have only warns. Click a glyph to spend an action, right-click to give one back.
- **Multiple attack penalty:** the bonus for your next attack is highlighted and moves after each attack, spell attacks included.
- **Bar:** up to five pages of ten slots, for anything in the dock and anything you can drag from a sheet, the sidebar or a compendium, as pictures with their cost and their names on hover (a setting shows every name). Number keys 1–0 use them; Alt+1–5 or the mouse wheel change the page. A weapon shows its next attack, and a click rolls it; right-click to pick another attack or to take something off the bar. With a target whose AC you may know, the roll needed is green, amber or red by its odds.
- **Tabs:** strikes, actions, spells, skills, inventory, exploration and your macros. Inventory has all your gear by where it is, to hold, wear, stow, drop or invest, with coins and Bulk. The Macros tab takes the place of Foundry's macro bar.
- **Conditions and effects:** in a row of their own, effects with the time they have left. Click a condition to raise it, right-click to lower it. New ones can have a duration.
- **Size:** drag the handle to move the dock and the grip beside it to resize it. Drag an open tab's edges to make it taller or wider. Double-click puts any of them back.
- **Search:** Ctrl+K finds any strike, action, spell, skill or item.

In a fight the dock folds to one line while others act.

## Around the map

- **Initiative tracker:** who acts now, then everyone after them, with health, conditions, your targets, and the reactions of creatures you run. The GM runs the encounter from it.
- **Creature card:** click a creature for its distance, cover, defenses and what you can do with it. Players see "?" for what they haven't learned. For someone dying it shows when they die and the recovery DC, with First Aid one click away.
- **Hover tag:** distance, health and one thing that helps, above the token.
- **Party frames:** everyone's health, with their distance in a fight or their exploration activity outside one.
- **Clock:** the world's date and time, and when someone's wounds can be treated again.
- **Dice tray:** quick dice and pools, above the dock while both are in the same corner.

Drag the tracker, party frames, clock or dice tray to move them. Alt+double-click puts them back.

In the tracker and the party frames, pointing at a creature lights its token. Click shows it (or selects your own), Shift+click targets it, double-click opens a sheet you own. Right-click targets too, except for the GM in the tracker, where it opens Foundry's menu. Alt+D brings the keyboard to the dock, then the tracker, then the party frames.

## For GMs

- Encounter difficulty and XP in the tracker.
- Secret Perception, Stealth and other checks for the whole party at once.
- Hide a combatant, mark it defeated or show its name from its card.
- Show a creature's portrait or token image to the players: right-click the portrait on the dock.
- Buttons on the clock that pass time.

Players see health as a word, such as Bloodied, on creatures whose numbers they may not read. "Health states" in the settings changes the words and the percentage each one starts at.

## Works with

None of these are needed.

| Module | What it adds |
| --- | --- |
| PF2e Combater (API 1.3.0 or newer) | Marks what works from where you stand, the planned turn, Auto-fill, Delay and Ready, learned intel, and one shared action count |
| PF2e Visioner | Cover on the creature card, Take Cover through its preview, its hidden-health rule |
| PF2e Guarder | Guardian reactions in the tracker |
| Range Finder | Ranges on the map while you point at a strike, spell or action |
| PF2e Dailies | Daily preparations from the dock |
| PF2e See Simple Scale Statistics | Grades an NPC's numbers from Terrible to Extreme for the GM |

## Settings

Every part can be turned off. World settings apply to everyone, and client settings let each player change their own screen.

## Translating

1. Copy `lang/en.json` to a file named after your language, such as `lang/fr.json`, and translate the texts on the right of each colon. Leave the names on the left and anything in braces, such as `{name}`, as they are.
2. Add the file to `languages` in `module.json`: `{ "lang": "fr", "name": "Français", "path": "lang/fr.json" }`.
3. Open a pull request.

`FeetWords` and `TouchWords` aren't shown: they list the words translated spells use for their range, separated by commas. Anything left out stays in English. Skills, conditions and other rules terms come from the PF2e system in your language.

## Feedback

Report bugs and ideas in [Issues](https://github.com/roileaf/pf2e-docker/issues). Changes are in the [changelog](CHANGELOG.md).

## License

GPL-3.0. The action glyphs come from the PF2e system's own font.
