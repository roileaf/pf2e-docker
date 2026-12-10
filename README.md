# PF2e Docker

A HUD for Pathfinder Second Edition in Foundry VTT v14. One dock at the bottom of the screen holds your character's defences, an action tracker drawn in the PF2e action glyphs, and tabs for everything you can do on your turn.

## The dock

- **Hero column:** portrait with an HP ring (temporary HP in blue), AC (gold while your shield is raised), Perception and Speed, and Fortitude, Reflex and Will buttons that roll.
- **Action tracker:** during encounters, three action glyphs and a reaction glyph. Using something from the dock spends its cost; on someone else's turn it takes your reaction. Slowed and stunned take actions away; quickened adds one. Going past what you have only warns and shows the excess. Click a glyph to spend an action; right-click to give one back. The count is stored on the combatant, so everyone sees the same thing.
- **Multiple attack penalty:** the bonus for your next attack is highlighted and moves after each attack, spell attacks included. It doesn't apply on other creatures' turns.
- **Conditions:** click to raise, Shift-click or right-click to lower.
- **Tabs:** Strikes (every attack bonus, damage and critical), Actions (your actions and the basic actions), Spells (by entry and rank, with slots), Skills, Inventory (consumables).

The dock follows the first token you control and own. Players with no token selected see their assigned character.

## Settings

Every part can be turned off. World settings apply to everyone; client settings let a player change their own screen.

| Setting | Scope |
| --- | --- |
| Dock | World |
| Show the dock, Dock size, Macros tab instead of Foundry's macro bar | Client |
| Action tracker | World |
| Spend actions automatically | Client |

## Coming next

Initiative ribbon, target card, party frames, GM tools, hotbar, command search, clock and dice tray. See the [concept mock](https://claude.ai/artifact/1eSQ2cvaNE9wdQ4PT3sX7Y).

## License

GPL-3.0. The action glyphs come from the PF2e system's own font.
