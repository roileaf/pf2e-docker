# Changelog

## Unreleased

- Dock: the tabs show about twice as much at once. Tiles fill the width (seven to a row at full size instead of three), and group names stand beside their tiles instead of above them. Your own actions are one group, the cheapest first. Burrow and Fly show only for creatures with that speed.
- Creature card: for someone dying it shows when they die and the recovery DC, with First Aid (stabilize) and the recovery check as the main buttons. Conditions stand on one line, and so do the buttons.
- Conditions that only come with another one (unconscious, blinded and prone while dying) are no longer listed beside it, in the dock, tracker, party frames, card and tag.
- Initiative ribbon: creatures of the same name are numbered (also on their card), and a reaction shows only once it is used. Pointing at a reaction or condition no longer opens two tooltips on top of each other, there or in the party frames. The GM still reaches PF2e Combater's reaction button by pointing at the creature.
- Dock: Administer First Aid asks whether to stabilize or stop bleeding. It did nothing before.
- Initiative ribbon: hit points are written under each creature (a word such as Bloodied where you may not see the numbers) instead of how many turns away it is. Up to three conditions stand beside the portrait, the worst first, also for whoever acts now. Creatures you target are marked. A long fight uses smaller portraits and a "+10" button for those out of sight.
- Dock: damage and healing are in one place, the box that opens when you click the hit points. The second, simpler box on monsters is gone.
- Dock: a Macros tab with your macro bar, all its pages. Click to run, right-click to edit or remove, drag to reorder or onto a dock slot, drop one from the sidebar to add it. It replaces Foundry's macro bar, which is hidden while the dock is open. Client setting; it takes the place of "Hide Foundry's macro bar while the dock is open".
- Initiative ribbon: the round is written out ("Round 4" instead of "R4"); the setting that shortened it is gone.
- Dock: the info icon opens a short card instead of a long list. Weaknesses, resistances and immunities come first, then the DCs others roll against in two rows, with a monster's lowest save marked. Class DC shows for characters only.
- The dock comes before PF2e Combater's window: it always keeps its actions, plan and End turn, and the window Combater opens by itself each turn is put away while the dock is on screen. One you open yourself stays. Client setting.
- Clock: one line during an encounter. Outside one it shows the daylight (your world clock's dawn and dusk) and when a hurt party member can have their wounds treated again, and the GM gets +10 min, +1 hour and +8 h (right-click goes back). Client settings.
- Hover card: now a small tag above the token with its distance, health and one thing that helps (a condition, or the roll that hits it). Clicking a creature on the map, in the initiative ribbon or in the party frames opens its card: distance, off-guard, cover (with PF2e Visioner), the roll that hits, defenses with "?" for what you haven't learned, what Recall Knowledge taught you, and buttons to target it, Recall Knowledge, Treat Wounds, ping, and for the GM damage, healing, hide, defeated and show name. World and client settings.
- Initiative ribbon: starts with whoever acts now and counts down to everyone else ("Next", "In 3 turns"), with a line where the next round begins. Health is a ring around the portrait, conditions show under the name. Long lists scroll. The hide, defeated, name and ping buttons moved to the creature card.
- Party frames: health rings, and each member's distance in a fight or exploration activity outside one. Players no longer see the character the dock shows twice ("hide duplicates" setting).
- Bar: a strike's slot is the whole strike. Using it asks which attack of the turn it is, with each bonus (and the roll needed, when you may know it) and the next one marked. Slots saved as one attack change over by themselves.
- The + that adds to PF2e Combater's plan no longer slides between buttons.
- Action tracker: it warns instead of blocking. Going past your actions still rolls, and the dock shows the excess (+1) until you right-click to give it back.
- Action tracker: runs only during encounters, so nothing runs out in exploration.
- Action tracker: a Strike on someone else's turn (Reactive Strike) takes the reaction instead of an action, with no multiple attack penalty.
- Action tracker: the reaction comes back every turn even if you used nothing from the dock; adding or removing combatants no longer resets the turn under way; spell attacks count toward the multiple attack penalty.
- A spell with no slot or focus point left, or a scroll you can't cast, no longer costs actions.
- Hotbar: a slot follows its weapon, weapon button or prepared spell when your lists change, and says so when it isn't available.
- Hotbar: dropping something on a filled slot fully replaces it; number keys go to Foundry's macro bar whenever the dock's slots aren't shown.
- Shift-click on a condition lowers it, as its tooltip says.
- The skill menu for Aid, Recall Knowledge and the like opens at the hotbar slot or search button instead of the screen's corner.
- Ribbon and hover card follow the system's name visibility setting: names are hidden only when tokens decide them.
- Hover card distance is measured edge to edge, with elevation, as the system does.
- Actions and feats with a frequency (once per day…) count down when used from the dock.
- Secret party checks no longer throw or ask for 3D dice.
- Ranges on the dock: strikes and spells show how far they reach, and what is out of range of your targets is dimmed with the reason. With Range Finder, feats, throws and skill actions count too, and resting the pointer on a strike, spell, action or slot shows its range on the map. Both have world and client settings. Needs Range Finder with the range API; without it, plain spell ranges and range increments are used.
- PF2e Visioner: Take Cover opens its preview (for players, on the GM's screen) and still costs its action, its "Hide Health Estimates on Hidden Tokens" setting also covers the hover card and the ribbon, and the hover card stays clear of its badges. Needs Visioner with the Take Cover API; with an older one, the system's Take Cover is used.
- Hover card: near the right edge it opens on the token's left instead of covering the token.
- PF2e Combater in the dock: marks on strikes, spells and actions for what works from where you stand (with the reason, target, average damage and range penalty on hover), the planned turn (hover a step to see its target, path or area on the map, click to run or undo it, right-click for target, destination, template, weapon and the rest, drag to reorder), Auto-fill with next plan, clear, undo clear and plan setup, a small + on the dock's own buttons that adds them to the plan, Delay and Ready behind an arrow on End turn, and what your character knows on the token hover card. Each has its own world and client setting. Needs PF2e Combater with API 1.3.0.
- PF2e Combater: the dock shares its count of actions, reactions and attacks, and action glyphs and End turn show in one place. Two settings, on by default.
- Ribbon: names, initiative and health line up in rows inside the ribbon; End turn and Begin fit their labels.
- Dock: Rest, Daily prep and toggles are small buttons at the hero's right edge; class/spell DCs share one row; conditions sit next to hero points; empty slots fade with a drag hint; thinner portrait ring.

- GM tools: party frames show each member's AC, Perception, Stealth and Will, with buttons that roll a secret check for the whole party (optional DC, one GM-only card). Click the dock's HP number to deal damage (with a damage type for IWR) or heal, to every selected token. The ribbon shows encounter difficulty and XP, and hide/defeated buttons on each combatant. Each has its own world and client settings.
- Damage and Crit buttons show their formula on hover.
- Skill proficiency badges use the system's rank colours.
- Skill pickers (initiative, Aid…) show each skill on its rank colour; Aid also lists your Strikes (attack roll against the Aid DC).
- Right-click a condition in the add menu to add it for a set time (1 round … 1 day, or a custom number of rounds/minutes/hours/days): a timed effect grants it and removes it when it runs out.
- Hero panel: Rest for the Night and Daily Preparations (PF2e Dailies); when dying, dying pips and a Recovery check that applies its result; wounded/doomed/dying chips adjust with click/right-click; info icons for defense DCs, senses and languages.
- Initiative ribbon: target and ping on hover for everyone; reveal name, scene link and clear movement histories for the GM; right-click a portrait (GM) for Foundry's combatant menu (edit, reroll, clear initiative, remove…); a corner grip resizes the ribbon and party frames; PF2e Visioner's stealth-initiative marker sits on the portrait.
- With "Hide Foundry's macro bar" off, the dock moves up so the macro bar stays visible.
- Space savers, each a client setting: no dock slot row when Foundry's macro bar shows; one-line party frames (stats on hover); party frames hidden while an encounter runs (the GM keeps the group checks); a compact round chip on the initiative ribbon.
- Initiative ribbon: a short name under each portrait (first name for PCs).
- Initiative ribbon: the roll die sits on the portrait; clicking it picks the skill to roll initiative with (the sheet's default starred on top, then best modifier); Shift+click rolls the default.
- Actions that roll one of several skills (Aid, Recall Knowledge, Escape, Arrest a Fall, Decipher Writing…) ask which skill first, best modifier on top, instead of failing.
- Works with your other modules: PF2e Combater's action/reaction glyphs and intel buttons and PF2e Guarder's reaction pips show on the initiative ribbon; Range Finder draws a range when you point at a strike, action or spell in the dock (its ruler buttons are hidden there); Animater plays from the chat cards the dock posts.
- Drag a strike's name to the hotbar: the slot rolls the next attack by the action tracker (Shift-click, or tracker off: pick the attack from a menu).

- Dock: hover cards with full details (scrollable, trait meanings on hover), Shift-click opens item sheets.
- Dock: weapon buttons (Draw, Sheathe, Drop, grip, versatile damage, thrown/melee usages), Reload and ammunition, attack skill actions take the multiple attack penalty with a right-click override menu.
- Dock: editable hero points and spell slots, prepared slots marked expended with right-click, skill actions on every skill, Exploration tab with activity toggles, grouped actions, shield panel (raise/lower, hardness, HP), speed follows the token's movement type, portrait opens the sheet, compact layout.
- Dock: hotbar with ten slots (drag dock buttons or macros, number keys 1–0), End turn, add-condition picker, Ctrl+K search.
- Dock: effects (spell effects, stances…) beside conditions; conditions and effects are icons with the value as a badge. NPC levels read "Level 13". NPC stats graded Terrible–Extreme for the GM when pf2e See Simple Scale Statistics is active. Weapon buttons share the strike's row.
- Dock layout: group labels in a left margin and one-line cards, a tighter hero column (one-line stat cells, one-line shield), sheet checkboxes (roll-option toggles) behind one line with a menu, class/spell DCs and immunities/weaknesses/resistances, and a drag handle on the top edge to resize (double-click to fit). No hotbar for NPCs; NPC skills they don't have fold away.
- Search: the highlighted result's details show beside the box; better ranking and an icon per kind of result.
- Initiative ribbon: GM controls (roll NPCs / everyone, begin, previous/next round and turn, end encounter), roll initiative per combatant, End turn for players on their turn.
- New: initiative ribbon, party frames, token hover card, clock and dice tray, each with its own world and client settings. Drag any of them to move it; Alt-double-click puts it back.

## 0.1.0

- First version: the dock with hero column, action tracker in PF2e action glyphs, multiple attack penalty, conditions, and Strikes, Actions, Spells, Skills and Inventory tabs.
