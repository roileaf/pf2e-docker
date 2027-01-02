# Changelog

## Unreleased

- The Spells tab shows spells added to a monster's sidebar actor while its token is on the map. It kept saying "No spells prepared or known".
- **Pick Up** has the + that adds it to PF2e Combater's plan, like Draw, Sheathe and Drop. Needs Combater 3.25.0.

## 1.49.0

- The dock has one small handle instead of two tabs. Drag it to move the dock, **Shift + drag** to resize it, and right-click it to lock both. Double-click puts the dock back, and Shift + double-click gives it its normal size. Rest the pointer on the handle to read this.

## 1.48.0

- Lock the dock: right-click its handle or its size grip, and it can't be moved or resized by accident, and neither can its open tab. The size grip goes away and a lock takes the handle's place; right-click that to unlock. Also in the settings, as **Dock: lock its place and size**.

## 1.47.1

- When chance picks a friend for a confused creature, its Strike rolls right away. It asked who the target was. A Strike from the dock by a confused creature no longer asks about allies either.
- On the card for a fall that does no damage, **Land** and **Hold on** no longer look like taking damage.

## 1.47.0

- **Falling**: a flyer that hasn't flown this turn is told before its turn ends, with a button to hover. When it does fall, a card shows the damage and Prone before you take them, offers Grab an Edge and Arrest a Fall, and lowers the token. It counts the feats, heritages, worn items, effects and spells that soften a fall, from Cat Fall to Gentle Landing. The GM sets how far it is, and can start a fall from the creature card (point at the token and press Alt+C). Undo takes it all back.
- **Confused**: on a confused creature's turn, chance picks who it attacks, friends too, with the Strikes that reach. The GM can pick again or someone else. After damage from an attack or a spell, a card rolls the flat check that can end it, unless PF2e Automations does.
- Each has a switch in the GM's settings.

## 1.46.0

- With Dice So Nice, the cards for Strikes, damage, saves and other rolls wait until the dice have landed, so they no longer give the result away. A card already on screen shows that its dice are rolling. **Cards wait for the dice** in the settings turns it off, for each player.

## 1.45.1

- A weapon that can also be thrown, like a dagger, shows the sword on the bar when a click makes its melee Strike. It had the throwing mark, which now is only on the throw itself and on weapons that are mainly thrown.

## 1.45.0

- Flurry of Blows and other activities of several Strikes open one card from the dock: each Strike's weapon, target and bonus, then one roll for the damage of the hits on a creature, so its resistances and weaknesses count once. It works for Flurry of Blows, Double Slice, Twin Takedown, Hunted Shot, Overwhelming Combination, Paired Shots, Flowing Spirit Strike, Triangle Shot, Rebounding Assault, Tandem Strike, Duo Dragon Kick and Time Dilation Cascade. Double Shot, Triple Shot, Twin Feint, Two-Weapon Flurry, Two-Weapon Fusillade, Recharging Flurry, Dual Finisher, Impossible Flurry, Haft Beatdown, Hindquarter Kick, Clan's Edge, Twin Shot Knockdown, Quick Reversal, Bullet Split and Rejoin in Flight have the card too, with separate damage rolls, as their rules say.
- The card counts right: the activity is paid for with its first Strike, its Strikes take no more actions, and each raises the multiple attack penalty when the activity says so (after both for Double Slice, once for Bullet Split). Closing it before the first roll costs nothing. It can be turned off in the settings.
- Hits, misses and other results on the cards have PF2e's own colors: green for a critical success, blue for a success, orange for a failure and red for a critical failure.

## 1.44.3

- "Roll for NPCs" on a save card no longer opens a roll window for each creature when PF2e Toolbelt is on. It was meant to roll straight away, as it does without Toolbelt.
- The roll buttons on the cards follow the system's keys: Shift-click skips the roll window (or opens it, if yours are off), and Ctrl-click rolls in secret. Rolling initiative from its card, the dock or the tracker ignored both.
- The initiative tracker keeps its size from turn to turn, so its Next button stays under the pointer. The line that marks the next round is now always there: without it, on a round's first turn, the portraits grew and the buttons moved.

## 1.44.2

- When your hands are full, each choice in the menu names the whole move and shows all it costs: "Swap with" takes 1 action, "Drop, then draw" takes 1, "Put away, then change grip" takes 2. A swap looked free, as the action was only on the button that opened the menu.

## 1.44.1

- When your hands are full, each choice in the menu shows only its own cost: dropping is free, and putting away takes an action. Putting one thing away to draw another is now called a swap, which costs nothing on top of the draw. The menu showed the cost of the whole move, so dropping looked like it took an action.

## 1.44.0

- When a character draws, picks up or grips something and has no hand free, a small menu asks what gives way: put it away, drop it, or keep one hand on a two-handed weapon. In a fight each choice shows what the whole move costs. Works for Strikes, bar slots and the Inventory and Spells tabs, and can be turned off in the settings. By 0utrider.

## 1.43.4

- A weapon with "Ammo is Built In" ticked on its sheet no longer says "No ammo" in the dock, and no longer counts the arrows it used before.

## 1.43.3

- With PF2e's "Tokens determine NPC name visibility" off, which is its default, players see creatures' names on every card. Skill actions, attacks, reactions, "You're next", Escape and the fight summary could still say "Someone". Thanks to 0utrider ([roileaf/pf2e-docker#12](https://github.com/roileaf/pf2e-docker/pull/12)).

## 1.43.2

- With the creature card off, the condition icons on the combat tracker's plates stand in a row over the name instead of covering it.

## 1.43.1

- On the combat tracker's plates, the hourglass no longer covers part of a two-line name, and numbered creatures show their whole name ("Crocodile 2" instead of "Croc… 2").

## 1.43.0

- An Elemental Blast's choice of one or two actions is under its name, without opening the arrow.
- **A styling pass over the whole module:**
  - Several cards at once no longer reach under the combat tracker, where the top one's title and close button were hidden. A long list of loot gives way and scrolls instead.
  - The combat tracker's plates show long names on two lines instead of cutting them short.
  - A spell on the bar shows its save as "Ref 21" or "Fort 21", which fits the slot, instead of "Reflex…".
  - Short of room, the folded dock's reactions keep their whole names, so "Reactive Shield" and "Reactive Strike" can be told apart.
  - Bulk is larger and easier to read in the inventory.
  - Four spell slots fit on one line. Spell slots, hero points and resource pips are easier to hit.
  - Search fields and other empty fields show their hint in the dock's own grey instead of brown.
  - Menus show their titles in normal letters, and a slot's right-click menu lines up on the left.
  - In the parchment theme, names on the bar are light on their dark picture; they were too dark to read.
  - Damage and Heal on the target card are red and green, as everywhere else.
  - The GM's loot card has gold ticks in line with their text, and one creature's loot no longer has a second line to tick all of it.
  - The search box has no empty strip under it, a strike with nothing to say under its name has no empty line, and the note about pinning journals takes one line instead of three.

## 1.42.0

- **Drop items on the dock.** An item dropped on the dock goes to the creature it shows, as if dropped on its token. From another creature, PF2e asks how many, and between players whether it is a trade or a gift. On a slot of the bar it still becomes a shortcut. A card tells the player what their character was given, and the giver gets a short message.
- **Coins on the GM's loot card.** They have a tick, so the GM can keep them from the players, and buttons to split them or put them in the party stash right there.
- Opening the loot of a creature again shows what it carries now. Coins and items added after its card came up were missing.
- A slot on the bar that costs more actions than you have left keeps its cost in the corner, in orange, and says how many are left, such as "1 left". It said "Needs", with the cost below.

## 1.41.2

- The menu behind an empty weapon's Strike shows Reload once for monsters, not twice.

## 1.41.1

- **A card for potions and elixirs.** Healing from a used item now gets the same card as a healing spell, with the amount and a button to apply it. It is for the allies you target, or for whoever used the item when none is targeted.

## 1.41.0

- **A monster's hands can be managed like a character's.** Behind the arrow of its Strikes are now Change Grip, and Draw before its first Strike in a fight as well. A weapon with the two-hand trait can be drawn in one hand or two. A two-handed weapon held in one hand has to be gripped with both before it can Strike.

## 1.40.0

- **Reload for monsters.** After a monster fires a weapon with reload in a fight, its Strike gives way to a Reload button that costs the weapon's reload in actions. Shots from the sheet count too, deleting the attack's card takes the shot back, and the GM can right-click the loaded count behind the Strike's arrow to empty it.
- **Monsters use the weapons they hold.** A Strike with a weapon that isn't in hand gives way to Draw, or Swap when the hands are full (an action for each thing put away), and a weapon in hand can be sheathed or dropped. Most monsters don't say what they hold, so until they do, their first Strike in a fight picks the weapon. Natural attacks are always ready. The GM can switch it off: "Monsters use the weapons they hold".
- A bar slot that says "Draw first" or "Reload first" shows how many actions that takes.
- Held items in the Inventory tab say "One hand" as well as "Two hands", for monsters and characters.

## 1.39.1

- **Starfinder: saves against Area Fire, Auto-Fire and grenades.** They now get the save card, for whoever is targeted or stands in the placed area. Damage from the attack goes on the same card, by each creature's result.
- **Starfinder fixes**
  - Auto-Fire and Area Fire no longer take four actions with PF2e Combater on.
  - Skill action cards give Off-Guard against a single attacker, as after a Feint, and the effects both games share.
  - Raise a Shield works for a shield without its own button.
  - Dying no longer lists Unconscious, Blinded and Prone beside it.
  - The GM's exploration menu offers every activity, not only those already on the character.
  - Greater Resolve halves the damage of a failed Will save.
- The button for a skill action's damage, such as a critical Trip's, says how much it is again.
- **PF2e Automations**
  - It now applies what a save does when PF2e Toolbelt's Target Helper rolls it, from Docker's card or from the chat. A reroll takes back what the first roll did.
  - A critical Trip no longer offers to roll its damage a second time: the card takes the roll PF2e Automations made and has Apply for it.

## 1.39.0

- **Stances, Rage and more as a fight starts.** After rolling initiative, a player gets a card with what their character can do for free right then: enter a stance (Reflexive Stance, Opening Stance), Rage (Quick-Tempered), Attune, Shift Immanence, and other feats and actions with that trigger.
  - Last fight's choice stands out. Tick **Every fight** after choosing, and it happens by itself from then on. **Undo** takes it back.
  - Abilities used before the roll, such as Swaggering Initiative and Scout's Warning, are on the card that rolls initiative.
  - The GM gets the card for characters whose player isn't there. Rage is left to PF2e Combater if it enrages barbarians, and so are reactions.
  - The setting **Stances and Rage as a fight starts** turns it off.

## 1.38.0

- **Recharging abilities.** After an ability such as a Breath Weapon, the dock dims it and counts the rounds until it can be used again. Clicking it still works, with a warning.
  - The GM can right-click it to change the rounds or make it ready, and gets a card as the creature's turn starts and it is back.
  - With PF2e Combater on, this is the count Combater keeps for NPCs. PF2e Workbench's recharge reminder is used if it is on. Otherwise Docker rolls the rounds, for NPCs and characters.
  - Deleting the ability's card from the chat makes it ready again. The setting **Recharging abilities** turns all this off.

## 1.37.0

- **Stunned goes down by itself.** As a turn starts, Stunned is lowered by the actions it takes, for characters and NPCs, and those actions stay lost for the turn. Stunned that lasts for a time, or comes from an effect, is left alone. The setting **Lower Stunned as a turn starts** turns it off.
- **Put things away after a fight.** When an encounter ends, each player gets a card to put away what their character still holds, all at once or one at a time. The setting **Ask to put things away after a fight** turns it off.
- **Drop held items when knocked out**, a new setting, off by default. The damage card says what falls along with Dying. Click it to keep it in hand, and Undo puts it back. Shields and free-hand weapons stay. It needs **Dying and waking up**.
- Each of these is left to PF2e Workbench while its own setting for it is on.

## 1.36.0

- **Dying and waking up.** When damage applied from Docker reduces a character to 0 Hit Points, it gains Dying as well: 1, or 2 from a critical hit or a critically failed save, plus its Wounded value. Nonlethal damage knocks it unconscious instead.
  - Damage while dying raises Dying. Healing wakes the character up, and raises Wounded if it was dying.
  - The cards say so before you click. Click the condition to leave it out, when something such as Orc Ferocity prevents it.
  - Undo, on the card or in the chat, takes the conditions back along with the hit points.
  - It also counts for Treat Wounds, Battle Medicine and the hit points box in the dock. Damage applied from the chat is not included.
  - Each part is left to PF2e Workbench while its own setting for it is on. The new setting **Dying and waking up** turns it off.

## 1.35.0

- **A card for fast healing and regeneration.** When a turn starts with either, a card above the dock shows how much it heals and the hit points before and after, with one click to heal and Undo. For regeneration it also says what deactivates it.
  - Players get it for their own characters, the GM for everyone else. A creature at full Hit Points gets none.
  - While PF2e Workbench's "Automatically apply persistent healing rolled by the system" is on, Docker leaves it to Workbench.
  - It is part of the **Damage card** setting.

## 1.34.2

- **PF2e Combater's window no longer flashes when a turn starts.** While the dock stands in for it, the window is now hidden before it is drawn. One you open yourself still shows and stays.
- **A new look for the fight summary in chat.** Each character has a row with their portrait, a bar for the damage they dealt, and what they took, healed and crit. Before, names and words could break in the middle.

## 1.34.1

- **Cards you moved to the top of the screen now go from top to bottom.** The newest is on top, older ones go down below it, and "more waiting" is at the bottom. In the lower half of the screen, and above the dock, the newest stays at the bottom.

## 1.34.0

- **Flat checks on the attack's card.** A Strike from the dock at a concealed or hidden target rolls its flat check along with it, and one card shows both. If the check fails, the hit is crossed out and there is no damage to roll.
  - For an attack rolled from the sheet, or a spell attack, the card has a button for the check.
  - Spells and other manipulate actions from the dock take one while you are grabbed, and spells while you are stupefied. If it fails, the spell is lost, and what it cost.
  - The GM gets a card for every failed check, with "Count it anyway".
  - Dazzled and blinded attackers and Blind-Fight count too. With PF2e Visioner's automatic visibility on, what it says the attacker sees counts instead of these conditions. While PF2e Flatcheck Helper is active, Docker leaves these checks to it.
- **See on the map who a card is about.** Pointing at a card outlines its creatures on the map, pointing at a row marks that one, and a click on its name takes you there. Players only see outlines on tokens they can see.
- **Fight summary.** When an encounter ends, the GM gets a card with the damage each character dealt, took and healed, their critical hits, the biggest hit, who went down and the Hero Points used. Show it to the players, without the difficulty and XP, or post it in the chat.
- Each of the three has its own setting.

## 1.33.0

- **Reaction cards above the dock.** When something happens that your reaction can answer, a card offers it: Use, or a button for each weapon, and Skip. The GM sees which players are still deciding and can remind them.
  - With PF2e Combater 3.20.0 these are its own reaction prompts, for every reaction it knows, and they follow its settings. Its chat card stays, and both always agree.
  - Without PF2e Combater, Docker offers Reactive Strike when an enemy moves away, makes a ranged attack, casts a spell or uses another manipulate action in reach. If PF2e Reaction is active, Docker leaves reactions to it.
- **"You're next".** A line tells players when their turn comes after the current one, with a button that opens their Strikes. If the creature is already on the dock, its "You're next" badge says so instead, and is now that button.
- **Reroll a missed Strike.** After a miss, a card offers the Hero Point reroll, then the damage roll if it hits. If your players can't see the results of rolls, there is no such card, unless you choose in the settings to show one after every attack.
- Each of the three has its own setting.
- The folded dock stays on one line when "You're next" or a target is on it: the reactions' names shorten first.
- **The cards above the dock can be moved and resized.** Point at them and drag the handle that appears, or the grip at their bottom right corner to make them bigger or smaller. They stay there while the dock opens and closes, also after a reload. Each person has their own spot and size. Double-click the handle to put them back above the dock, or the grip for their normal size.
- **Cards for saves show what the damage does**, as those for attacks do: hit points before and after, with resistances, weaknesses and immunities counted in. Half and double are there too, for the GM for each creature, and creatures that share a name are numbered.
- **Shield Block card**: the hit points a block leaves, half and double, and Undo once it is taken.
- **Damage card for spells nobody rolls for**, such as Force Barrage, and a green one for spells that heal. Both are for whoever the caster targets when rolling.
- **The GM sees when a player's damage waits.** After 10 seconds a line says how much, with a reminder for the player and a button to apply it for them.
- Players' buttons say "Take" and the GM's "Apply" on every card.
- A folded card shows whom it hits; hover it to see by whom. A long weapon name gives way first.
- **Waiting cards above the dock no longer vanish.** When more than three wait, a line above them says how many more there are; click it to see them all.
- **An attack with no target asks whom it is for.** In an encounter, a Strike from the dock lists the enemies you can see, those in reach first. You can still roll without a target, and closing the list spends nothing. New setting **Ask for a target**.
- **Roll damage on a card after every hit**, not only after a reaction or a reroll. It stays until you use it, unlike the message in the chat. New setting **Roll damage after a hit**. It steps aside while PF2e Workbench rolls the damage by itself.
- **The GM's dock follows the turn** to each monster, also when a player ends their turn or the tracker's Next turn is used. New setting **Dock: follow the turn**. For a player with more than one character it switches between them.
- **Players target with a click is now on by default.** Worlds where the GM has never changed this setting get it too.
- **Reaction keys and buttons answer the waiting card.** Shift+1 to Shift+4, and the reactions on the dock, now do the same as Use on the card, so the reaction counts for the attack that set it off. The same goes for Shield Block. Before, the reaction was spent and the attack stayed as it was.
- **Readable plans.** With PF2e Combater's planned turn, the target moves up a line, steps have short names ("Double Slice" instead of "Double Slice -> +1 Striking Longsword"), and an activity's other Strikes are icons until it is their turn. Steps there are no actions left for are gone.
- The target no longer sits alone on a half-empty line when Combater's planning buttons are there without a plan, and the steps of a plan no longer lie on top of each other.
- The creature card closes when you open a tab of the dock, which it used to cover.
- With the sidebar closed, the dice tray no longer lies on the chat's pop-ups or its text box: they move up.
- An End of turn card you closed no longer comes back a round later.
- **Raising a shield no longer brings back an earlier hit** to block, not even one you had closed. Only a hit that lands while the shield is up offers Shield Block.
- If the shield goes down before you answer the hit, the damage card takes its place. Before, the hit disappeared.
- **"The fight is won" card for the GM** once every enemy is down, with a button to end the encounter. Foundry still asks first.
- **Old targets no longer stick.** A Strike asks again when your target is dead, out of reach or an ally, a creature that falls is no longer targeted, and the GM's targets are let go when a monster's turn ends.
- The target list numbers creatures that share a name, like the initiative tracker does.
- Old damage cards no longer come back in a new encounter, and a splash card keeps to the creatures that stood there when it hit.
- The clock makes room for the initiative tracker while initiative is being rolled too.
- Before the encounter begins, the dock says "Ready to begin" instead of "Not your turn".
- The party frames' resize grip no longer covers the last member's hit points.

## 1.32.2

- **Silent Calendaria notes no longer show on the clock**, for the GM or players. They stay in Calendaria's own calendar.

## 1.32.1

- **Actions that contain other actions no longer cost extra.** After Doctor's Visitation, its Battle Medicine is part of the action, and so are the Trip in Slam Down, the reload in Running Reload and the spell in Spellstrike. Before, Docker only did this for Strikes, Strides and Steps. It reads what an action includes from its text, and also works for free actions. Feats that give a second or additional Strike, such as Quick Reversal, count both.
- A contained action that takes more actions than its activity costs only the difference: Administer First Aid in Doctor's Visitation makes it 2 actions.
- With PF2e Combater, this needs Combater 3.18.0.

## 1.32.0

- **Clearer Elemental Blasts.** A kineticist's blast now has a line for ranged and one for melee in the Strikes tab, each with its range, attacks and damage. Drag either line to the bar.
- **Weapon Infusion from the dock.** The arrow on a blast has the melee and ranged infusions beside the damage type and the number of actions. Until Weapon Infusion is on, a button there uses it.
- A blast on the bar shows a bow or a sword, like a weapon, and its hover says which it is, how far it reaches and its damage. Right-click it for both ranged and melee attacks, or to pick the damage type and infusions.

## 1.31.0

- **Docker for the GM only.** New world setting **Who uses Docker**: Everyone, or Only the GM. With Only the GM, players see nothing of Docker, so they can keep Foundry's own screen or use another HUD such as PF2e HUD. Damage to their characters comes to the GM's damage card, and the GM can choose for them in a 10-minute break and roll their initiative. Rolls and requests in the chat still work for players. Loot cards need Docker on the player's side, so hand loot out from the sheets in this mode.
- The dice tray no longer blurs the map behind it, which cost performance for nothing.

## 1.30.0

- **Prepare to Aid is easier to find.** On your turn in an encounter, the Aid button reads **Prepare to Aid** and shows its cost of one action, in the Actions tab, on the bar and in the search. The rest of the time it is **Aid**, the reaction. A click does what it did before.

## 1.29.1

- The damage card no longer fills the console with "Failed to parse damage formula" errors. The numbers on it were right.

## 1.29.0

- **The damage card goes to the player.** When an attack's damage is rolled against the character of a player who is logged in, the card to apply it shows on that player's screen, and no longer on the GM's. The GM still has it for NPCs and for characters whose player isn't there.
- **Handled cards leave after 5 seconds.** That goes for saves, damage, skill actions and the others, for the GM and the players. Damage could be undone from its card for 20 seconds, and the GM's skill action cards stayed until closed. A new setting, **When the GM's handled cards leave**, can keep the GM's until the turn ends or until they are closed. Cards with something left to do stay. A repair, a refocus, an identified item and a character's death still show for 20 seconds.

## 1.28.0

- **Special resources on the dock.** Counters that rule elements add to a character or an NPC show on a line under the shield: small ones as dots, bigger ones as a number. Click one to use it, right-click to get it back. An alchemist's versatile vials stay on their own tab. ([#10](https://github.com/roileaf/pf2e-docker/issues/10))

## 1.27.0

- **Drop effects and conditions on the dock.** Drag one from a journal, a compendium, the chat or the sidebar onto the dock, and it goes on the creature the dock shows, as if you dropped it on its token. With several creatures selected, all of them get it; on the GM's empty dock, drop it on a party member. On a numbered slot it still becomes a shortcut.

## 1.26.2

- **The party on the GM's empty dock is easier to read.** Someone who isn't on the scene has a faded portrait, but their name and numbers stay bright. With nobody on the scene, nobody is faded.

## 1.26.1

- **No dark box behind the party buttons on the dock.** With frosted glass on, the GM's checks on the empty dock had a second background.

## 1.26.0

- **Smoother in worlds with big sidebar lists.** Foundry keeps the list of every sidebar tab on the page, also those you aren't looking at, and thousands of sounds and actors can slow the whole game down. The dock now takes the hidden ones off the page and puts each back when you open its tab. In one big world the game went from about 35 to 120 frames a second. It's on by default, and each user can turn it off: the setting is Faster with big sidebar lists.

## 1.25.0

- **Fewer full-size cards above the dock.** With several cards, only one is open: the newest that needs something. The others fold to a line that keeps the button to press next, such as Apply. Click a line to open that card. A card that only waits for someone else stays folded with its reminder.
- **Readied actions have a button on the dock.** They no longer take a card each. A button beside the dock's handle shows how many are readied, and opens a list: use yours or let it go, and the GM can remind the others. Without a dock on screen, the cards are still there.

## 1.24.3

- **A dying NPC moves in the initiative order too.** When an NPC gains the dying condition, it moves to directly before the creature whose turn it is, as a knocked-out character does. One that just dies stays where it is. If PF2e Workbench is set to move characters only, the dock moves the NPCs.

## 1.24.2

- With PF2e Combater, the Grapple, Trip or Shove from a monster's **Grab, Knockdown and Push** card takes only what the card says. The improved versions no longer cost an action, and none of them add to the multiple attack penalty.

## 1.24.1

- A spell cast from the dock is counted once. With PF2e Combater, and PF2e Toolbelt's Actionable turned on for spells, a 2-action spell took 4 actions.

## 1.24.0

- **After a monster hits.** When a Strike that lists Grab, Knockdown or Push hits, the GM gets a card above the dock with the Grapple, Trip or Shove, rolled without the multiple attack penalty. It costs 1 action, or none for the improved ones. On the monster's next turn, a card offers to keep hold of whoever it still holds. The setting is Grab, Knockdown and Push.
- **Critical specialization.** After a critical hit's damage, a card shows what the weapon group does: Off-Guard for a sword, Immobilized for a bow, the saving throw and then Prone for a hammer, an axe's damage to a second creature. Groups that only move the target have no card. The setting is Critical specialization.
- **Effects of spells.** Cast Haste, Guidance, Bless or another spell that only puts an effect on someone, and a card gives it to whoever was targeted, at the rank it was cast. Casting it again replaces the older one. Immunity, such as Guidance's, is on the card too. The setting is Effects of spells.
- **Help with persistent damage.** First Aid to stop bleeding now has its card: the flat check against DC 10, or the bleed damage on a critical failure. A creature's card has new buttons, Stop bleeding and Help with persistent damage. Helping costs 2 actions, and the GM picks DC 15, DC 10 or that it ends. With PF2e Combater, helping stays Combater's. The setting is Help with persistent damage.
- Players get these cards for their own characters, and Undo takes back what was applied. Nothing is done by itself.

## 1.23.1

- The GM's card for a skill action stays until you close it, also once everything on it is done, so Undo stays within reach. It left after 20 seconds, or 3 minutes unused. When there are more than three cards, the finished ones wait out of sight and come back when there is room.

## 1.23.0

- **Results of skill actions.** After Demoralize, Trip, Grapple, Shove, Disarm, Feint, Bon Mot and other skill actions, a card above the dock shows what the result does, a click for each: Frightened and the 10 minutes of immunity, Prone and the damage, Grabbed until the end of the next turn, a dropped weapon. What goes wrong is there too, on whoever rolled. One button does it all, and Undo takes it back. Nothing is done by itself.
  - Also Climb, High Jump, Long Jump, Tamper, Arcane Slam, Whirling Throw, First Aid to stabilize, Treat Poison, Treat Disease and Subsist, and feats whose own text says what each result does, such as Dirty Trick or Evangelize.
  - Off-Guard from a Feint counts only for the one who feinted. On a success it is over after their next melee attack.
  - Players get the cards of their own characters, and can reroll their own failure with a Hero Point there. They see no DC.
  - What another module, such as PF2e Automations, has already applied shows as done. A creature that is immune shows as immune.
  - First Aid, Treat Poison and Treat Disease need their target targeted when they are rolled.
  - The setting Results of skill actions, under rolls, turns it off.

## 1.22.0

- The encounter difficulty and XP count every character as part of the party, also one no player owns, such as an iconic just added. They were left out or counted as enemies, so the fight showed as harder than it was. A character set to the opposing side still counts as an enemy.
- **Delay and Jump in, without PF2e Combater.** The small arrow on End turn now opens Delay and Ready on its own. Delay passes the turn on, and an hourglass in the tracker shows everyone who is waiting. End turn becomes Jump in: press it during anyone's turn, and yours comes when that one ends. A GM has to be online for a player to jump in. With PF2e Combater counting the turn, its own Delay is used as before.
- **PF2e Bestiary Tracking on the creature card.** What the GM reveals there now fills in a player's card: AC, saves, Perception, weaknesses, resistances and immunities. Vague descriptions stay words, and Open brings up the creature's page.
- Readying an action without PF2e Combater ends the turn, as it should. The two actions were spent, but the turn could stay where it was.

## 1.21.0

- The token hover tag and the creature card count spell attacks, Elemental Blasts and thrown weapons for the roll that hits, not only the first Strike. The tag shows the two easiest attacks that reach; the card lists them all.
- The creature card shows what a creature saves on against your spell DC, or a kineticist's class DC. Players see it for the saves they know.

## 1.20.3

- The buttons on an NPC's dock stand on one row, beside the hit points, and the name has the whole line above them. Beside very long hit points they stay in two rows.

## 1.20.2

- The GM's dock no longer has a creature card button: the dock shows the same things already. **Alt+C** still opens the card.
- Party frames on one line: conditions no longer push a character's name out, or the exploration activity over the hit points. Up to three conditions show, or two and how many more; point at the number for their names. An activity with no room is in the row's tooltip.

## 1.20.1

- The compass has moved beside the tent in the GM's party strip, so it no longer takes a row of its own. Fortitude and Reflex are Fort and Ref there, to make room.
- Tooltips no longer cover the button they are for, at the bottom of the screen above all.
- 10-minute break: the GM's card no longer has "Something else" for the characters the GM picks for. Leave them alone if they do nothing special; only players who still have to answer are counted. On a player's card, the button says "Nothing listed here".

## 1.20.0

- **Exploring**: the compass in the GM's party strip lists what each character does while exploring, and changes it with two clicks.
- **Roll initiative from a card**: when a fight starts, each player gets a card to roll initiative, with Stealth picked for a character who was avoiding notice. A scout's +1 is added by itself (+2 with Incredible Scout). The GM sees who still has to roll, can remind them, and rolls for characters without a player. There is a setting to turn it off.
- **Since your last turn**: as your character's turn starts, a card lists the damage and healing it took, its new conditions and what ended. It names an attacker only if you could see it and know its name. There is a setting to turn it off.
- **Identify from the Inventory tab**: unidentified items have a magnifying glass outside encounters. A player's click asks the GM; the GM's opens the identify window.
- **A card for every creature in the combat tracker**: pointing at one shows its hit points, reaction, conditions and effects with the time they have left. Move onto the card and point at a row to read it. It replaces the plain tooltip and the time chips that covered the picture; an hourglass marks who something ends for this round. Players see only what they may know.
- The Plates combat tracker no longer cuts off long names, and the hidden-name mark sits under the initiative. Spotlight shows that mark on the waiting creatures too.
- **Unidentified effects stay secret from players everywhere.** The list of what to counteract named the ones on their own character. A condition such an effect gives no longer shows them how long it lasts.

## 1.19.4

- **Tidier carousel in the initiative tracker:** each creature is one framed card with its name, hit points and health bar inside. The bar was missing. What is running out stays within the card, and the mark for a hidden name moved out of the middle of the picture.
- In every look of the tracker, a reaction that is used shows its arrow under the red line again.

## 1.19.3

- The icons beside a creature's name on the GM's dock stand in two short rows, so its name and hit points have room again.

## 1.19.2

- **A quick way to a creature's card for the GM,** whose click on a token selects it:
  - The dock has a card button beside Intel, for the creature it shows.
  - **Alt+C** opens the card of the creature you point at, on the map, in the initiative tracker or in the party frames, and closes it again. Players can use it too, and it can be changed under Configure Controls.

## 1.19.1

- **Clearer pictures in the initiative tracker.** The conditions, the target mark and PF2e Combater's Intel brain no longer cover them: a click opens the creature card, which has all three, and pointing at a creature still names its conditions. With the creature card turned off, the icons stay.
- The GM's creature card has a button for PF2e Combater's Intel editor.

## 1.19.0

- **Damage and conditions on the save card.** After a save, the card finishes the job:
  - **Roll damage** is on the GM's card once everyone has saved, for abilities like Constrict too.
  - **Take** gives each creature the damage its save leaves. The GM can click it for players' characters as well.
  - **Conditions:** the card offers those the text gives for the result that was rolled, like Frightened 2 on a failed save against Fear, with their duration when it is a simple one. One the creature already has isn't offered or lowered.
  - **Apply to all** does everyone's damage and conditions at once, and Undo takes a creature's back.
- **Rerolled saves are marked** on the save card, with a Hero Point's or Mythic Point's icon beside the result.
- **The creature card lists effects** beside the conditions: spells, stances, auras and afflictions, with the time they have left. Players only see those the token shows, and never an unidentified one's name. The info icon beside each condition and effect opens its rules text.
- **Tooltips in Docker's own look** all over the module. Hovering a party portrait shows a small card with the saves, exploration activity and conditions.
- Fixed: Docker's quick tooltip timing also applied to tooltips outside Docker. They keep Foundry's own timing again.

## 1.18.1

- The 10-minute break button above the party frames sits beside the loot sack again, not on a row of its own.

## 1.18.0

- **Identify in the 10-minute break.** When the party carries something unidentified, players can pick Identify and which item. The GM's card has a button that opens the window on that item: PF2e Toolbelt's tracker when its Identify is on, else PF2e's own. The player's card shows what the item is once the GM marks it identified. The card after the break counts what is still unidentified.

## 1.17.0

- **Escape card.** When a grabbed, restrained or immobilized creature's turn starts, its card above the dock says who holds it and offers the ways out, best first, with the multiple attack penalty. Getting free removes the condition; a failure offers another try or a Hero Point reroll. The GM is asked who holds a creature only when nothing says so.
- **Aid from start to end.** On your turn Aid asks whom to help and spends the action. When that ally's turn starts, your card offers your best skills and a Strike with what each roll gives. The bonus is added to the ally's next attack roll or skill check. The GM can change the DC.
- **Ready.** Ready a Strike or another single action for two actions. A card keeps it, with your attack penalty, until you use it as a reaction, let it go or your next turn starts. With PF2e Combater, Ready opens Combater's window; the card, and Aid prepared in either module, are shared with Combater 3.16.0 or newer.
- **Why a target is off-guard, and how to get it there.** The creature card names the ally you flank with or the condition, and the AC it leaves. When the target isn't off-guard, it says how far the nearest flanking place is, and Show where marks it on the map.
- **Find things in the Inventory tab.** Type part of a name, or show only weapons, armor and shields, consumables, scrolls and wands, or what isn't identified yet.
- **Repair from the dock.** Outside encounters, a damaged shield or item has a hammer. Its card shows the item's Hit Points, the DC and what each roll gives; the Hit Points go on by themselves, with Undo. A critical failure rolls the damage, less the item's Hardness. You can repair what another player carries too, when a GM is online.
- **Refocus.** Outside encounters, a button beside your Focus Points gives one back for 10 minutes.
- **10-minute break.** The GM calls it with the tent among the party's buttons. Each player picks Treat Wounds, Repair, Refocus or something else, whichever would help; the GM sees who did what and passes the 10 minutes once for everyone. The card then lists what is still missing and offers another 10 minutes.

## 1.16.1

- **Recovery checks beside PF2e Workbench.** A check's result is applied again when Workbench's own handling is ticked on your computer but not allowed in the world. When Workbench gives Wounded, it alone decides how much, so Bounce Back and Numb to Death work.

## 1.16.0

- **Recovery check card.** When a dying character's turn starts, their player gets a card above the dock with what each roll would do, a button to roll, and one to stabilize with all Hero Points. After a failure they can still reroll with a Hero Point, stabilize, or take it. The GM's card shows who is dying, reminds the player or rolls for them, and can undo a death. The setting for saves, hits and turn reminders turns it on or off.
- **Knocked-out characters move in the initiative order.** A character reduced to 0 Hit Points moves to directly before the creature whose turn it is, so everyone can help before the first recovery check. Undoing the damage moves them back. The GM can turn this off, and it stays out of the way when PF2e Workbench does it.
- **The Recovery button gives Wounded.** When a recovery check ends Dying, the character now becomes Wounded, or more so, and stays unconscious at 0 Hit Points.

## 1.15.0

- **Count a hazard's successes from the dock.** Each way to disable a hazard has dots: click to count a success, click again to take it back. How many it takes is read from the hazard's text, and the GM can change it. When a player succeeds at a check you asked for, their card has a button that counts it (two for a critical success). Mark disabled lights up when the dots are full; the GM decides. No other module is needed. With PF2e Hazarder, Hazarder keeps the count as before.

## 1.14.0

- **Hazards on the GM's dock.** Select a hazard to see its defenses, Strikes, reactions and routine, and what notices and disables it. Ask sends a player a card to roll that check, without the DC. With PF2e Hazarder 1.0.0 or newer, its parts, successes and actions are shown and counted too.
- **Hand out loot.** When an encounter ends, the GM gets a card with what the defeated creatures carried: pick what the party finds and show it. Players take items, put them in the party stash or split the coins. The sack in the party strip does the same for a chest or a body.
- **Damage card for the GM.** When damage is rolled against a target, a card shows its hit points now and after, with resistances and weaknesses counted. Apply all, half or double, and undo it. Bombs list everyone in the splash.
- **Frosted glass.** An optional look that lets the map show through the dock, the initiative ribbon, the party frames, the clock and the dice tray, blurred. Off at first; each person chooses for themselves, and how solid it is.
- **Clearer lists.** The lists to pick a creature, a check or an item, and the Strikes tab, are easier to read.
- **Chests, merchants and the party token no longer open an empty creature card,** and a player's click no longer targets them.
- **Parchment colors are readable again:** names in the initiative ribbon, the open tab and a weapon's range.

## 1.13.0

- **Saves, hits and turn reminders above the dock.** Cast a spell that asks for a save and everyone it affects gets a card: roll the save, see the result and take the right share of the damage. The GM's card shows who has rolled, rolls for the NPCs and reminds a player. After a roll you can reroll with a Hero or Mythic Point from the card. It works with PF2e Toolbelt's Target Helper. The GM can turn the cards off for everyone, and each player for themselves.
- **Shield Block.** Hit while your shield is raised, the card says what a block leaves of the damage and what it does to the shield.
- **End of turn.** A card lists what is left to do: persistent damage, its flat check and Frightened going down.
- **Area spells pick their targets.** Place a Fireball's template and everyone in it gets the save card; move the template and the targets follow.
- **Sustain reminder.** On your turn a card lists the spells you are sustaining, with a Sustain button. Ending the turn from the dock or the tracker without sustaining one asks first.
- **Afflictions, with PF2e Afflictioner.** The dock shows each poison and disease with its stage and next save. The saves Afflictioner asks for show as a card.
- **Give items and coins.** Right in the Inventory tab: Give to… in an item's menu, or click your coins. The other player is asked to accept.
- **Quick Alchemy.** The Inventory tab has a view to make bombs, elixirs and vials. Items past their time say Expired.
- **Tooltips no longer cover the menu a click opens.**

## 1.12.0

- **Cast from scrolls and wands in the Spells tab.** The tab now has its own tabs, as on the character sheet: Spells, Rituals and Activations, each only when there is something in it. Activations lists the spells you can cast from identified scrolls, wands and spell gems that aren't stowed away, with their rank, range, save or attack, and actions. A click casts the spell and uses up the scroll or the wand's daily use. One that isn't in your hand says Draw: the first click draws it for an action, the next casts it. A wand already used is greyed out.
- **Ranges for scrolls and wands.** Hovering one in the Inventory tab or on the bar shows its spell's range on the map, unless it is unidentified.
- **Overcharging a wand costs its actions.** Casting again from a wand already used that day wasn't counted.

## 1.11.1

- **Two hands show as two hands.** In the Inventory tab, the move button of something you hold in two hands has two fists instead of one, and so does "Hold in two hands" in the menu for moving an item.

## 1.11.0

- **Intel from the dock.** With an NPC in the dock, the GM has a brain icon beside the info icon. It opens PF2e Combater's Intel window for that creature, to see and change what the party knows, in or out of combat. Needs PF2e Combater 3.14.0; it isn't shown without it, or with Combater's Intel switched off.

## 1.10.1

- **Players can target with a click.** With the new setting "Players target with a click", a player who clicks a token they don't own targets it, and its card opens as before. Clicking it again keeps the target; Shift-click adds a token to their targets or takes it off. The GM turns it on for the table, it is off by default, and the GM's own clicks don't change. If Smart Target already targets on every click, Docker leaves it to that module.

## 1.10.0

- **Counteract checks, step by step.** The player picks what to counteract, the GM confirms its rank and DC, and the roll's card says whether it worked and why. Only GMs see the DC, and declining or cancelling costs nothing.
  - **Dispel Magic, Cleanse Affliction, Clear Mind, Sound Body and Sure Footing** ask what they are for when cast from the dock. So do Break Curse and Cursebreaker when used from it.
  - **Other feats, spells and items** with a counteract check have a Counteract button on their chat card, such as Sever Magic, Mercy, Consume Magic or Contagion Metabolizer. The rank and modifier come from the item's text, which has to be in English.
  - **Only what fits is listed:** spell effects, conditions, curses, diseases and poisons on you, your allies and whoever you target. "Something else" covers the rest, like magic items and areas.
  - **Several at once**, as with Venom Purge: one check for each, and you can leave some out.
  - **Suppressed:** the card says so when Clear Mind, Sound Body or Sure Footing only just misses.
  - The GM gets a button on the card that removes what was counteracted.
- **When something must counteract you**, as with Guarded Thoughts or Prismatic Shield, you give your rank and DC and the GM rolls for it.
- Search the dock for **Counteract check** to roll any other one with your own numbers, or **Counteract check against you**.
- Fixed: pressing Enter in the dock's search could also press the main button of the window it opened.

## 1.9.0

- **Counterspell, step by step.** Use Counterspell from the dock and it walks you through it:
  - **The GM says what is being countered.** A small window offers the spells cast lately, with the rank and spell DC filled in. The GM can change both, or decline.
  - **The player picks what to spend.** Only slots and prepared spells that qualify are listed. The GM can allow any slot, for feats like Clever Counterspell.
  - **The roll's card gives the answer:** countered or not, and why. Only GMs see the DC, and a Hero Point's reroll updates the result.
  - The slot and your reaction are spent when you roll. Declining or cancelling costs nothing.
- **Mythic Counterspell** is one button in the same window, for characters who have the feat and a Mythic Point left. It uses mythic proficiency and spends the point.
- A macro linked to the feat with PF2e Toolbelt's Actionable still runs instead.

## 1.8.0

- **Select several creatures, run them together.** With two or more of your creatures selected, the dock now shows all of them, with their hit points, and acts on everyone at once:
  - **Damage** and **Heal**, with a damage type if you want one.
  - **Conditions:** add one to everyone, raise or lower it, or give it for a set time. A small count shows when only some have it.
  - **Roll initiative** for all who haven't yet, adding them to the encounter if needed.
  - **Checks and saves,** with an optional DC (or a DC by level), all on one card. The GM's rolls are secret.
  - **For the GM:** hide or show them, mark them dead, change their side, or make them weak, normal or elite.
- **One of them at a time.** Click a face for that creature's own dock, and "selected" to go back to the group. Right-click a face for its creature card, or Shift-click to let it go.
- **Players too.** Anyone who owns several creatures gets the same view, without the GM's buttons.
- **Prefer it as it was?** Turn off the setting "Dock: several creatures at once".
- **Fixed:** Escape with one of the dock's menus open now closes only the menu, and keeps your tokens selected.

## 1.7.7

- **A fuller party view for the GM.** With nothing selected, the party's portraits now fill the dock, with AC, Perception and conditions under each. Hover for saves and exploration activity.
- **Choose how the party looks.** The new setting "Dock: the party with nothing selected (GM)" switches between portraits with numbers, cards with saves and exploration activity too, or only portraits, names and hit points.
- **Settings in groups.** The module's settings are sorted into nine folding groups. Foundry's search opens the ones with a match.
- **Fixed:** the party view in the dock now updates right away when a member's hit points or conditions change.

## 1.7.6

- **A see-through tracker no longer blocks the map.** With the initiative tracker's background fully transparent, its empty spots let the mouse through: clicks there reach the map, and they no longer drag the tracker. Move it by the Round label or the space around the GM's buttons, or Alt-drag any visible part.

## 1.7.5

- **Back to the party view.** As the GM, after clicking a party member in the empty dock (say on a scene without their token), press Escape or click the map to let go of them and see the party again, just as you'd release a selected token.

## 1.7.4

### Added

- **Jump in while you delay.** After Delay, the dock says "Delaying" (or "Delaying · after Goblin") and shows a Jump in button where End turn was: your delayed turn comes next, when the current turn ends. Needs PF2e Combater 3.11.0.

## 1.7.3

- **Reorder the tabs.** Hold a tab for a moment, then drag it along the strip to put it where you want. The order is kept (per browser); a quick click still just opens the tab.
- **No more empty line on the dock.** With a Combater plan, the target and End turn now sit beside the plan instead of dropping onto a line of their own when the effects fill the top row.

## 1.7.2

- **The search finds conditions.** Type a condition's name (Dead included) and pick what to do: add it, raise or lower it, take it away, or add it for a set time (1 round to 1 day), the same as right-clicking it in the condition menu. The time can be typed too: "prone 1 min".

## 1.7.1

- **A clearer creature card.** AC, saves and Perception are tiles that show what the party has learned in PF2e Combater's Intel: the number, or the band (Low, Mid, High) when the GM reveals bands, AC included (needs PF2e Combater 3.10.1). Low is green, High red. What's known (weaknesses, resistances, immunities, senses) sits under a *Known intel* header as chips, with an *Open* button for the whole Intel window.
- **The GM sees the players' health word beside the numbers**, "Hurt 3/6", on the hover label and the card.

## 1.7.0

- **Side and elite/weak switches for the GM.** With an NPC in the dock, two buttons beside its stats change it with a click: Enemy → Neutral → Ally (its tokens' dispositions follow), and Normal → Elite → Weak through the system's own adjustment. Shift-click goes back.
- **Neutral creatures look neutral on the tracker.** PF2e keeps a neutral creature's side as empty, and the tracker read that as an enemy.
- **Dead in the condition menu.** Foundry's dead status, with its skull, is listed among the conditions; in an encounter it marks the creature defeated too.
- **Known intel on the creature card.** Once the party has learned something about a creature, the card has an Intel button that opens PF2e Combater's read-only Intel window: everything learned, strikes and actions included. Needs PF2e Combater 3.10.0.
- **Recall Knowledge stays on the creature card** whenever you have a character, whether or not the dock shows it, however much is already known.
- **An empty Macros tab says how to add one**, with a New macro button in plain sight.

## 1.6.2

- **Actions now run the macro PF2e Toolbelt's Actionable links to them**, the same as the sheet's Use button (for example a Quick Alchemy macro). If the macro is cancelled, no action is spent.

## 1.6.1

- **A moved dock stays where you put it.** It was kept relative to the middle of the map, which shifts with the window's size and the sidebar, so after logging in with a different window, or with the sidebar open, the dock turned up somewhere else. It now keeps its distance from the nearest edges of the window. A window too small for that only squeezes it onto the screen; your spot comes back in a bigger one. A dock moved with an older version keeps the spot it shows the first time you load this one.

## 1.6.0

- **Players move only on their turn** (#9). A new world setting, *Encounters: players move only on their turn*, decides what happens when a player moves a token outside its turn while an encounter runs:
  - **Off** (the default): nothing changes.
  - **Warn:** the move goes through, the player is told it isn't that token's turn, and the GM is told who moved what.
  - **Block:** the token doesn't move.
  - An eidolon, familiar or minion moves on its master's turn, and a summoner on the eidolon's. Tokens with no part in the encounter move freely, the GM can always move any token, and movement is free again once the encounter ends.
- **A quick switch for the GM** on the initiative tracker, next to the turn buttons: one click goes Off → Warn → Block, with a walking figure, an amber warning or a red lock to show which. It changes the same world setting.

## 1.5.0

- **Treat Wounds and Battle Medicine have Docker's own window**, in place of PF2e Workbench's macro dialog; Workbench is no longer needed for them:
  - **Who:** everyone on your side, with their hit points, distance, and how long they're still immune to you. Those you target start picked; Ward Medic lets you pick more.
  - **DC cards:** each DC with what it heals (and on a critical), and a bar with your odds of each outcome. It starts on the highest DC where you have at least an even chance.
  - **Switches** for Risky Surgery, Mortal Healing, Assurance and Battle Medic's Baton, when you have them, and a row naming your other feats at work and what each does here.
  - The check is the system's own roll. The healing, any harm, and the immunity effect are applied for you, through the GM for creatures you don't own, and one card in chat says what happened.
  - The rules follow Workbench's: Medic Dedication, Robust Health, Godless Healing, Magic Hands, Forensic Medicine, Continual Recovery, Ward Medic, Chirurgeon, Natural Medicine and Clever Improviser.
  - **Roll the healing myself:** a switch for players who like rolling their own dice. The healing then waits on a button in the chat card.
  - **A world setting to keep the odds from players**, for tables that prefer it. The GM always sees them.
- **Who is immune, at a glance.** The Battle Medicine and Treat Wounds cards say whether your target can take it ("Can take it", "Immune 50 min"), greyed out when it can't. Hovering them lists who on your side is immune, with their picture and the time left.
- **Treat Condition** (the Medic archetype) opens a window of its own: who has a condition it can reduce, which one, the DC of its source, and what each outcome would leave. The condition goes down or up for you, and it costs its 2 actions.
- **After updating, restart the world** (not just F5) so the GM can apply a player's healing to creatures the player doesn't own.

## 1.4.4

- **A +1 min button on the clock**, beside +10 min, +1 hour, +8 h and +1 day. Right-click it to go back a minute.

## 1.4.3

- **Tabs that don't fit move into a More menu.** When every tab shows on a narrow dock, the names were cut short (Stri…, Acti…). Now the last tabs go into a **More** menu at the end of the strip, so the others keep their names in full. The open tab always stays on the strip; pick one from More and it takes a place there.

## 1.4.2

- **Ticked players are cleared after showing a picture.** When you show a journal picture to only some players, the ticks reset once it is sent, so the next picture starts with nobody ticked.

## 1.4.1

- **The scene journal's pictures in the Journals tab.** Image pages and the pictures inside its text pages, the linked page's first, as thumbnails under This scene:
  - **Point at one** to see it larger.
  - **Click** to open it for yourself.
  - **Right-click** to show it to every player, or tick some of the players online and show it only to them (the ticks are kept for the next picture), or to open its page.
  - Read once per journal and kept until a journal changes, so the dock stays quick.

## 1.4.0

- **A Journals tab for the GM**, beside Macros, both in the empty dock and with a token selected:
  - **Search** every journal and page as you type; each result shows its journal or folders. Arrows and Enter, or click; Shift pins instead of opening.
  - **This scene:** the scene's journal (and page) one click away, with **Link a journal** / **Change** to pick another from a search, or unlink it.
  - **Pinned:** drag journals or pages here from the sidebar; drop one on a pin to put it before it.
  - **Recent:** the journals you opened lately, filled in by itself.
  - Right-click any of them to open it, show it to the players, pin or unpin it, link it to the scene, or forget it. Each GM has their own pins and recent list.
  - Quick with big worlds: the search reads an index built once and kept until a journal changes, and typing redraws only the results.
- **A better journal picker in the scene settings.** One field in place of Foundry's two menus: type to search every journal and page, pick a journal or one page of it, with Open and Unlink beside it and a preview of the page under it. It saves the same way as before.
- **Carousel tracker names stay on their card.** In the Carousel look, a long name (Blue Dragon (Adult), Hobgoblin General) ran over the next cards; it now ends in an ellipsis, and the full name shows on hover.

## 1.3.47

- **Drawing hero actions works on Foundry 14.** With PF2e Toolbelt's Hero Actions, a draw failed with an error whenever one of the drawn cards had no label in the deck's table. Docker now loads the Hero Point Deck's pages when the game starts, so Toolbelt can name every card it draws, for the GM and for players.
- The hero action windows start on their main button, so Enter takes the new cards ("Got it") or gives the picked ones.

## 1.3.46

- **Docker's own windows for PF2e Toolbelt's Hero Actions.** Toolbelt still keeps the rules and the cards; Docker gives them a proper look:
  - **Hand:** the new **Hand** button in the Actions tab's Hero actions section opens a character's cards in full, with the trigger set apart, and Use, Chat and Discard on each card. Draw, Trade and (for the GM) Give sit at its foot, with the hero points beside them. It updates as the hand changes.
  - **Give (GM):** the whole Hero Point Deck as compact cards (name and trigger) with a full-card preview beside them. Search by name or text, see who already holds each card, pick several and give them to one or more party members at once, optionally marking them drawn and posting to chat.
  - **Trade:** your cards and another character's side by side. Pick one of each, or let them choose. If you control both characters it swaps at once; otherwise Toolbelt's usual trade request goes to the other player.
  - **New cards flip in:** when a character draws, is given or trades for cards, their player sees the new cards turn face up.
- Giving hero actions no longer goes through Toolbelt's Give dialog, so it works on Foundry 14 without the earlier workaround.

## 1.3.45

- **The GM's empty dock shows each party member's portrait.** With no token selected, the party under "Select a token, or pick" now shows the picture from each character's sheet (the token's when the sheet has only a stand-in), larger and upright, instead of a small round token with a health ring: the hit points are written under it already. A member whose hit points aren't shown gets an edge in their health's colour.
- **Right-click a party member there for their card**, the same card as clicking them in the tracker or the party frames; right-click again to close it. It works for members with no token on the scene too. A click still selects them.

## 1.3.44

- **Give works from the dock on Foundry 14.** PF2e Toolbelt's Give (hero actions) failed before its window opened, with "fromUuidSync was invoked on UUID 'Compendium.pf2e.journals…' which references an Embedded Document": Foundry 14 refuses that lookup for the Hero Point Deck's pages. The dock's Give now loads the deck first, so the window opens with every card named. Toolbelt's own Give button on the character sheet still has the problem until Toolbelt fixes it.

## 1.3.43

- **Hero Actions from PF2e Toolbelt on the Actions tab** (thanks to Adramach). With Toolbelt's Hero Actions turned on, a character's drawn actions are a group of their own: click one to use it for a hero point, hover it for its text, right-click to post it to chat or discard it. Draw, Discard, Trade and (for the GM) Give sit beside them, as Toolbelt allows.

## 1.3.42

- **Every skill of an action can go on the bar.** In the Skills tab, right-click an action and drag any of its skills from the menu (Demoralize's "Stealth: +3", say) onto a slot: that slot rolls the action with that skill. Right-clicking a skill action's slot lists its skills too, to roll it once with another one; a plain click still rolls with the slot's own.

## 1.3.41

- **An action rolled with another skill stays in its group.** Giving an action a skill the character is untrained in (Demoralize with Performance, say) moved it behind its group's "Show more" and greyed it out, as if it couldn't be used. A skill you chose for an action now keeps it on show.

## 1.3.40

- **Roll a skill action with another skill.** For a feat that lets an action use a different skill (a bard who Demoralizes with Performance): right-click the action in the Skills tab, choose **Roll with another skill…** and pick the skill. It is kept for that character: a click rolls the action with it, it shows that skill's modifier, the action also appears under that skill's filter, and dragging it to a dock slot keeps the skill, so the slot rolls it the same way. The usual skill stays in the right-click menu, along with **Stop rolling with…** to undo it.
- **Roll an inline check for the whole party.** As GM, **Alt+click** the post-to-chat icon of an inline check (`@Check[perception|dc:22]`, in a journal, a sheet or the chat) to roll it for every party member at once: the secret party check card, against the link's DC, with the hero point rerolls. A plain click still posts it as before.

## 1.3.39

- **The drawers look right again.** 1.3.38's control-group chips shared a style name with the sections of the dock's drawers, squeezing spell ranks, action groups and macro pages into a narrow column. They now have their own.

## 1.3.38

- **Control groups.** As in strategy games: select some tokens and press **Ctrl+Shift+1–0** to save them as a group, then **Alt+Shift+1–0** to select that group again; press it twice quickly to go to it as well. While no token is selected, the groups show as chips above the dock, with their number, a name ("Wolf ×3", or your own), and a line for how hurt they are. Click a chip to select its group; right-click to rename it, save the selection into it, or delete it. Groups are kept per user and per scene; players can group only their own tokens. Both keys can be changed in Configure Controls.

## 1.3.37

- **Party faces show with animated tokens.** A character whose token is a video (`.webm`) or a random-image wildcard path showed a broken picture in the GM's empty dock, the party frames and the combat tracker; their portrait is shown instead. A picture that fails to load for any other reason shows Foundry's default silhouette rather than a broken image.

## 1.3.36

- **Tapping your own creature selects its token even when another module hides it from you.** A familiar or companion whose token a vision or hiding module draws hidden from its own owner is now selected when you tap it in the faces above the dock or in the party frames, instead of only showing in the dock. Tokens the GM has hidden are still left alone.

## 1.3.35

- **Switching between your own creatures works when one isn't on the map.** A player clicking their own creature with no token on this scene in the party frames now gets it in the dock (before, nothing happened; with the dock off, a message says it has no token here). Going back from a familiar or companion to your character from the faces above the dock works again, as does switching while the ruler or another tool is in use. A creature picked by hand stays in the dock until a token is selected, for players as well as the GM.

## 1.3.34

- **Recall Knowledge cards compare the roll with the creature's DCs** (thanks to Tom Cabanski). With one creature targeted, the card marks each skill and Lore result against the creature's identification DCs, for the standard DC and for broad and specific Lore. Pick a later attempt to see how the same roll does against the higher DCs, with no reroll. The GM gets notes for Dubious Knowledge and Unmistakable Lore. Players see the DCs and results only when "Dock: share the roll needed with players" is on. With several targets, a player character or no target, the card lists the totals as before.
- **A compact Recall Knowledge card** ("Recall Knowledge card", each person's own): the best result at the top, skills and Lore in one short table, and each result as a coloured pill. Detailed stays the default.
- **Results use the system's own colours** for critical success, success, failure and critical failure, also where the system's colours aren't available.

## 1.3.33

- **Fewer tooltips that only repeat what is on screen.** Gone from the hero point popup's − and + buttons, the party strip's check and save buttons (the eye still explains secret rolls and prompts), the clock's Downtime tag and the dock's Hero/Mythic pips. Icon buttons, shortened names and right-click hints keep theirs.

## 1.3.32

- **Hero point changes read plainly.** The chat card and the popup now show what each member had and what they have now (1 → 0, 0 → 1) instead of the change and the total (−1 → 0).

## 1.3.31

- **Hero points have a popup, like XP.** The hero point button in the GM's party strip opens it: each member's points as pips to click, a row to give one to (or take one back from) everyone, and Give, which writes the changes and posts them in the chat. Pips being added are ringed, ones being taken back turn red, and each row shows the change (+1 → 2) before anything is given. Mythic characters' mythic points work the same way.

## 1.3.30

- **The initiative ribbon has seven looks to choose from** ("Initiative ribbon: look", each person's own):
  - **Portrait plates** (the new default): the picture fills each card, with the initiative in its corner, the name and HP at its foot and an HP bar along the bottom edge. The one acting now stands taller in a gold frame.
  - **Strip**: the round portraits as before.
  - **Refined strip**: the strip, with the one acting now laid out wide and back-to-back turns by one side on a shared tint.
  - **Track**: portraits threaded on a line, gold for the rest of this round.
  - **Banners**: banners hang from a brass rod, longer the sooner they act.
  - **Spotlight**: a card for the one acting now, with name, HP bar, what is ending and actions, the rest small beside it.
  - **Carousel**: framed portraits with their initiative, the name on a label, the actions left on the portrait.
- **The one acting now shows what runs out soonest** (in every look but the strip): the next two effects or conditions to end, with the rounds left.
- **Turn changes glide.** The cards slide to their new places, the one that just acted fades in at the back, and the one acting now lights up as it arrives. Nothing moves when the system asks for less motion.
- **"Initiative ribbon: background" applies to every look.** At 0 the round and the buttons get small plates of their own.
- Combater's action glyphs stay clickable in every look.

## 1.3.29

- **The dock sits in the middle of the map you see**, between the scene controls and the sidebar, instead of the middle of the whole window. With the sidebar open it no longer leans to the right.

## 1.3.28

- **The DC by level menu colors its harder steps like PF2e's rarities.** Hard (+2) is uncommon, very hard (+5) rare and incredibly hard (+10) unique, as in the GM Core's DC adjustments table, in the system's own colors.

## 1.3.27

- **The party lock hides while the frames sit beside the dock.** There they follow the dock and can't be dragged, so the lock has nothing to do. It shows again once the frames are on their own.

## 1.3.26

- **Exploit Vulnerability raises your shield for free** when you have the shield implement's initiate benefit (level 5 and up), as long as a shield is in hand and not already raised. Only uses from the dock do this, not PF2e's chat button.

## 1.3.25

- **Effects with no description show their info card again.** It names the effect and says what clicks do, instead of showing nothing.

## 1.3.24

- **The dock opens again for a creature with a modular weapon**, such as a bayonet. Its Adjust Modular choices stopped the whole dock from showing.

## 1.3.23

- **The party list drags from anywhere, and the grip bar is gone.** Grab it by any row, button or gap; only the DC box and the lock don't move it, and a click that slips a few pixels is still a click. The lock is now a small round button on the panel's corner, shown on hover and always while locked, so the GM's strip keeps its three rows.
- **Secret check results are easier to read.** Each player is a row with their modifier and d20 roll beside the total, which sits in a badge: filled green for a natural 20, red for a natural 1. Against a DC, the row's edge and the total take the degree's colour, and the total's tooltip names it.
- **The GM can reroll a player's secret check with a hero point.** Each row has a hero button: it spends one of that character's hero points (a mythic point for a mythic character), rerolls in secret and keeps the new roll, as the rules say. The card then shows the total it replaced. Once per character per check.
- **The chat prompt for a party check is one wide button** to roll from, in the same style as the secret results.
- **Battle Medicine and Treat Wounds use PF2e Workbench's macro** when Workbench is on: it picks the DC, heals the target and adds the immunity effect. Battle Medicine still takes its action from the turn.
- **Actions that include Strikes or Strides pay for them.** After Sudden Charge, Twin Takedown, Flurry of Blows and the like, the Strides and Strikes they make take no more actions from the tracker (Strikes still count toward the multiple attack penalty). PF2e Combater's catalog says what each includes when it knows; otherwise the action's own text does.
- **The dock redraws faster for spellcasters**, keeping each creature's spell lists until its spells change, and no longer piles up listeners when it's closed and opened again.

## 1.3.22

- **The save buttons on the GM's party strip say Fortitude, Reflex and Will in full**, like Perception and Stealth beside them.

## 1.3.21

- **The party list moves only by its grip, and can be locked.** A small bar on top has a grip to drag it by and a lock that keeps it where it is (kept per browser). Rows and the gaps between them no longer move it, so a click that slips doesn't drag it away.
- **Granting XP or levels posts a card to the chat**, so the players see who got what, and who is ready to level up.
- **The eye on the GM's party strip is now a switch.** Crossed out: secret checks, as before. Open: Perception, Stealth and any other check from the menu go to the chat as a check each player rolls, against the DC when one is filled in.
- **Fortitude, Reflex and Will are quick buttons on the GM's party strip**, in a row of their own under Perception and Stealth. They follow the eye too: secret saves, or a prompt in the chat.

## 1.3.20

- **Players can move the party list by dragging any character row.** Before, only the thin gaps between rows grabbed it. A click on a row still selects as before, and buttons still act as buttons.
- **Stream long sounds moved to Playlist Plus.** It's about audio, not the dock, so the setting is gone from PF2e Docker. If you had it on, turn it on again under Playlist Plus.

## 1.3.19

- **Ctrl+Shift-click uses something without counting it toward the turn** (Cmd+Shift on a Mac), instead of Alt-click. Holding Alt made the dock fold into a single row. The roll stays public and keeps its dialog, and the message about it now shows its real text instead of a raw key.
- **No Strikes tab on a creature with no strikes or blasts.** The dock opens on Actions instead of an empty "No strikes." panel.
- **RP queue pills use RP Frame's red for urgent and blue for hold on.** Urgent was amber before and hard to tell apart from waiting.
- **Bar modes no longer lock during a fight.**
- **The combat tracker redraws faster in big worlds.** It measures whether it overflows only when its width or its creatures change, rather than on every redraw.

## 1.3.18

- **The RP strip looks like RP Frame's banner.** Each person waiting is a pill with their place and name: gold while waiting, red when urgent, blue when holding on. The speaker gets a larger portrait, and the timer sits in its own box.
- **The RP strip can do more of what the banner did.** Players see "Waiting for GM" when the GM drops off, and the player first in line gets a button to take the spotlight when nobody is speaking.
- **New world setting: Stream long sounds.** Sounds over a minute (music, long ambience) play as a stream instead of being decoded whole and kept in memory, so a long session stops slowing down. It's off by default.
- **Alt-click a dock action to use it without counting it toward the turn.** Buttons get a dashed edge while Alt is held, and a choice made from a menu opened this way isn't counted either. Combater still counts the chat card until its own update is out.
- **Dragging a macro onto the dock's Macros tab puts it where you drop it.** Free slots and empty pages show up while you drag.

## 1.3.17

- **The GM's empty dock follows RP Frame scenes.** It now redraws when a scene starts, changes or ends, so the RP strip shows up and RP Frame's banner hides, without first having to select a token.

## 1.3.16

- **The RP strip's queue faces stay small for the GM.** The dock's own button styling stretched them to fill the strip and hid its text.
- **Dragging in the combat tracker starts straight away.** The GM no longer has to hold a creature still first: press and move it. A short click still opens its card.

## 1.3.15

- **RP Frame scenes in the dock.** With RP Frame active, a strip under the dock's tabs shows who is speaking, the queue and your place in it, with buttons to join, go urgent, hold on, finish or delay. The GM gets the speaker's turn timer, Next and End scene, and picks or removes people from the queue. Your place shows on your portrait. RP Frame's own banner hides while the dock shows the strip. Join, Urgent, Hold on, Finish and Delay can go on the bar. Settings: *Dock: RP Frame scenes* and *Dock: show RP Frame scenes*.
- **The GM reorders the combat tracker by dragging.** Hold a creature in the dock's tracker and drag it to a new place; initiatives change the same way PF2e's own tracker does it. Escape cancels.

## 1.3.14

- The Spells tab names every spellcasting entry, the only one too, with how it casts, its DC and its attack, such as "Prepared · DC 21 · Attack +11".
- A spell's detail card says which entry it is from.

## 1.3.13

- The faces for your other creatures (familiar, companion, summons) have a row of their own above the dock's tabs, so the tab names keep their room.

## 1.3.12

- Dock tab labels end in "…" when the row is crowded, instead of showing only the middle of each word.
- Players no longer see faces for other players' characters (or their familiars) in the dock's row of faces, even in worlds where everyone owns the whole party. The character on the dock still shows, so covering for someone works.

## 1.3.11

- Ten more colour themes under **Colours**: Crimson, Verdant, Midnight, Ember, Arcane, Glacier, Starfield, Abyssal, Parchment (light, for bright maps) and High contrast. Each is checked for easy-to-read text.

## 1.3.10

- Showing players a button (Alt+L) works on the whole dock: bar slots with strikes, spells, items, skills or saves lead players to where those live in their own drawer, and mode tabs, pages, side panel rows, action glyphs, hero points and the skill filters can be shown too.
- The strike choices chevron has no tooltip.

## 1.3.9

- Initiative ribbon settings, each person's own: token image or portrait, how solid the background is (0 to 100), whose turn it is shown highlighted, larger or both, and the GM's turn buttons in a row or a column.
- Rolling initiative from the dock offers Perception, Stealth and "Other skill…", with the sheet's own initiative skill first when it is something else.
- In a fight the bar is the combat one: the Exploring and Downtime tabs can't be picked until it ends.
- Fewer tooltips: the ones that repeated what is on screen or explained a click are gone, and the long ones say just the name. Mouse gestures are on the wiki's Keyboard and mouse page.

## 1.3.8

- The dock follows the bar on show: with the combat or downtime bar up while exploring, the panel beside it has your reactions instead of "Exploring as", and the Exploration tab steps aside.
- Two settings say what they do now: "Party frames: beside the dock" goes right of a corner dock, and "Dock: bar follows the mode" points to the mode tabs on the dock's top edge.

## 1.3.7

- The Health States colour row has a full colour picker beside the presets and the hex box, all three kept in step.

## 1.3.6

- **A colour for each health state**: full health is deep green, nearly dead deep red and down near-black, standing out from their neighbours. The GM can pick any state's colour in the Health States window: six presets, a hex code, or back to the usual. Rings wear the colour; words are drawn a shade lighter so they read on the dark panel.

## 1.3.5

- A slot added to the exploring bar no longer turns up in combat and downtime: modes nobody arranged keep the bar they showed before the change.
- The range line in a hover card names a ranged weapon's distance as a range ("Range 60/360 ft"), as it already did a reach.

## 1.3.4

- A weapon's hover card says how many actions it takes to reload (a bow 0, a crossbow 1; a creature's attack from its reload trait).
- The hover card no longer repeats a weapon's range or reach while the range line against the target says it.

## 1.3.3

- Party check results in chat use PF2e's own colours for each degree of success, and for natural 20s and 1s.
- The GM's empty dock drops the hover card on party portraits: name and hit points are already on show. Only a member off the scene still says so.

## 1.3.2

- **The party in the GM's empty dock**: with nothing selected, each member shows their hit points under the name, and the GM's party strip sits under "Select a token, or pick". The party frames step aside meanwhile.
- **Hero points and rest for the party**: the GM's strip gives everyone a hero point (right-click takes one back) and runs Rest for the Night for the whole party.
- **XP award, in the dock's style**: each member with portrait and new total, a Level tag when one is reached, and PF2e's own presets in two rows: encounters (Trivial 40 to Extreme 160) and accomplishments (Minor 10, Moderate 30, Major 80).
- The GM's strip takes two rows, so it is no wider than the frames, and spells out Perception; its hover text opens above the buttons.
- Party frames beside the dock go to its right when the dock is in the corner, and leave room for the GM's strip.
- The dock's top edge stays on one line: long tab names give way before the grip and resize corner wrap under.

## 1.3.1

- **Award XP**: an XP button on the GM's party strip opens an award with presets (Trivial 10, Low 20, Moderate 40, Severe 80, Extreme 120), an amount for everyone or for each member, and each member's new total, flagged when it reaches a level.
- **Milestones** (setting "Party: levelling"): the button becomes Level up, which takes the ticked members up a level.
- **Award XP when a fight ends** (setting, for the GM): the award opens as an encounter ends, filled with what the encounter was worth.

## 1.3.0

- **A bar per mode**: exploration, combat and downtime each have their own five-page bar. Tabs on the dock's top edge switch between them; by default the bar follows the moment (a fight shows the combat bar, its end the exploration one). A new setting turns the following off. The GM turns downtime on and off from the clock's mug tag, which shows green while it is on.
- **Pages**: one page button with arrows above and below, round from the last page to the first. Right-click it for the page before; rest on it while dragging to turn the page and drop there. Changing mode pops the slots in, changing page slides them in from its side.
- **Passives**: an NPC's passive abilities show in the Abilities tab and in Find; auras are tinted, with their radius.
- **Party frames beside the dock** (setting): pinned to the dock's left edge, or on top of it when the dock is in the corner; they move and scale with it.
- **Open the sidebar on load** (setting): Foundry's sidebar opens on the chat when the game loads.
- Bulk is a small badge on the corner of an item's amount, instead of a line under its name.
- The hover card opens faster, and the next one opens at once when moving between cards.
- The spell list's rank column is narrower.
- Conceal Spell and other spells with the red book keep their own picture.
- A card's roll and range no longer push "60 ft" onto a line of its own.
- Fewer tooltips that only repeated what is on show.

## 1.2.3

- **Pick a party member**: with nothing selected, the GM's dock shows the party, each with a health ring. A click selects that member's token and pans to it; a member who isn't on this scene is shown in the dock until a token is selected.
- The dock keeps its width from creature to creature: without reactions, the bar's slots take the side panel's room.
- The spell list keeps where it was scrolled to through redraws, such as undoing a spell use.
- With Calendaria on, the GM's click on the weather tag opens Calendaria's weather picker.
- The clock's time steps gain +1 day.
- Party frames moved to the lower half of the screen grow upward, the first member at the bottom.

## 1.2.2

- With Calendaria's "sync clock with pause" on, the clock shows whether time is running: a green edge and a live dot while it runs with the game, an amber edge and a pause mark while it is stopped. In a fight too.

## 1.2.1

- With Calendaria on, the clock's hover shows Calendaria's full date and says a click opens the calendar, instead of PF2e's date and "open the world clock".

## 1.2.0

- **Calendaria**: with Calendaria on, the clock shows its date, the year, sunrise and sunset, and a daylight bar that follows them. Tags show the weather and temperature, season, moon phase and today's festival. Up to three of today's notes are listed (click one to open it); a click on the clock opens Calendaria's calendar. In a fight the clock stays one line, with the temperature and how many notes the day has.
- **Strikes on the bar say what they are**: a sword, bow or throwing mark tells melee, ranged and thrown apart, and a count shows the ammunition or thrown weapons left.
- **Pictures for NPC strikes and abilities**: strikes and abilities that come with only the system's stock picture take the art of the same weapon, feat, action or monster ability from the system's compendiums, or a picture for a natural attack such as jaws, claws or a tail.
- An ability's uses left are a small count in the slot's corner instead of a line of text.
- Long names on the bar break at a syllable with a hyphen, from 8 letters on.
- The hover card of a weapon shows its reach, or its range for a ranged one.
- Fixed: secret rolls and links in hover card descriptions showed light text on a pale box.

## 1.1.0

- **Starfinder 2e**: Docker now runs in Starfinder Second Edition worlds. Condition icons come from the running system, and the Skills tab groups Hack, Operate Device, Drive and the other vehicle actions under "Machines".
- **Area Fire and Auto-Fire**: area weapons (flamethrowers, grenades and the like) are now on the Strikes tab instead of missing, with their DC and their two actions (one for a grenade). Automatic weapons offer Auto-Fire beside their Strike. Both cost their actions and count as an attack; bar slots, Find and the hit hint show the DC rather than a roll to hit.
- Starfinder's conditions (glitching, suppressed, untethered) are left out of the condition picker in Pathfinder worlds, unless the creature already has one or Starfinder Anachronism is on. Glitching can be raised and lowered in place.
- When PF2e Combater's "Hide Auto-fill from players" is on, players also stop seeing the dock's marks for what works from where they stand.
- New setting **Hide Foundry's macro bar**: it never shows, even with the dock closed. Your macros stay in the dock's Macros tab.
- New setting **Dock: stay open without a token**: the dock stays on screen with your macros, for a GM without a creature of their own.
- New setting **Dock: where it sits**: bottom middle, or the bottom-left corner with the players list moved up above it.

## 1.0.1

- Docker's tooltips open almost at once instead of after Foundry's half-second wait. Other modules' tooltips keep Foundry's timing.
- With PF2e Combater 3.7.1, the planned steps on the dock update much faster after a target, hit point or time change.

## 1.0.0

The first full release, and the first on Foundry's package list. It is the same as 0.2.17.

- **The dock**: strikes, spells, skills, gear, actions, hit points and conditions in one place, with a bar for what you use most. It counts your actions and your multiple attack penalty.
- **Around the map**: an initiative tracker, a card for any creature you click, party frames, a clock and dice.
- **For GMs**: encounter difficulty and XP, secret checks for the whole party, and the choice of which players' rolls stay secret.
- Works with PF2e Combater, PF2e Visioner, PF2e Guarder and Range Finder. None of them are needed.

## 0.2.17

- **Secret rolls**, a new window in the module's settings for the GM: tick a save, Perception, a skill or a single action, and players' rolls of it from the dock always go to the GM alone. Their roll window can't make it public, and dice thrown by hand or typed in aren't offered. A skill covers its actions.
- Recall Knowledge rolled by Docker follows PF2e's **Show Secret Checks**: everyone sees the roll when that is on, unless the GM ticked it as secret. With Combater's Recall Knowledge it stays secret.
- Fixed: a player who throws dice by hand or types in real ones saw the secret Recall Knowledge die. It now always rolls by itself, unseen.

## 0.2.16

- Right-click a planned step: **Best placement** and **Other destination** have arrows. The menu stays open while you step through the spots, the map shows each one, and the menu says how many enemies and allies an area catches. Needs PF2e Combater 3.7.0.
- The creature's tactic (Boss, Brute, Healer…) is beside Auto-fill. Click it to change how Auto-fill plans. Needs PF2e Combater 3.7.0.
- The GM's row of monsters above the dock is gone: click a token to put it on the dock, or a creature in the initiative tracker and then **Select** on its card. Players keep theirs, for a companion or familiar.

## 0.2.15

- The Skills tab's group filters have their own row under the window, so they no longer scroll away or take up its space.

## 0.2.14

- The Skills tab shows every action again, each group in its colour. Click a group's name to see only that group, and again to see everything. Fights and exploring each remember it.
- Your skills are back on top, on one line. Click a skill's name to see only what it can do, or its number to roll it. The line under it is its rank. What doesn't fit and the untrained skills are behind the button at the end, and the arrow puts the line away.

## 0.2.13

- New Skills tab. Every action is sorted by what it is for: hinder a foe, get around, stay unseen, find out, talk, heal. One group shows at a time, so the tab is small; the last one, "All skills", has the skills themselves. Fights and exploring each remember their own.
- Each action shows the roll you need against your target when its DC is known, otherwise your bonus.
- Drag an action to move it, also onto another group's name, or right-click it to hide it. Each character keeps their own layout, and "Put everything back" undoes it.
- Right-click an action for the multiple attack penalties, or for the other skills that can roll it.
- GMs: point at a button on the dock and press Alt+L, and it glows on every player's dock, after whatever leads to it. Press it there again to stop. Players can turn the glow off in the settings.
- The new setting "Skills tab: order" sorts each group from A to Z.
- Untrained skills start hidden and what they are for waits behind "Show more", except Feint and Create a Diversion.
- Encouraging Words and Divine Disharmony only show for characters with the feat.

## 0.2.12

- Drop the clock on the chat log to pin it to the top, and drag it off to put it back over the map.

## 0.2.11

- The clock can sit at the top of the chat log, with the new setting "Clock: where it is".

## 0.2.10

- PF2e Combater's "Auto-fill at turn start" works with the dock. It used to need Combater's own window to open.
- The dock follows PF2e Combater's settings as soon as you change them.

## 0.2.9

- Changing a monster's bar shows at once. A slot you emptied stayed on the dock until something else redrew it.
- The panel beside the bar is gone while it has nothing in it, such as for a creature without reactions, and the dock is narrower.
- A hint or a card closes when what it was about goes away, such as a macro you took off the bar.

## 0.2.8

- The bar has up to five pages of ten slots. Change them with the numbers beside it, the mouse wheel or Alt+1–5; drop something on a number to put it on that page.
- Anything can be a shortcut: every button of the dock (gear, End turn, rest, your target's card…), conditions, effects, the sheet's checkboxes, and whatever you can drag from a sheet, the sidebar or a compendium, such as journals, roll tables and scenes.
- Recall Knowledge from the Actions tab, the bar or the search asks which creature it is about when you haven't targeted exactly one, so PF2e Combater can run it. "Something else" makes the plain secret roll.

## 0.2.7

- Players have a brain beside their target on the dock: Recall Knowledge about it, without opening its card.
- The hover tag shows your target's distance again. The dock no longer does, so it was missing from both.

## 0.2.6

- Clicking the button of an open menu, such as the checkboxes or the hit points, closes it instead of opening it again.
- Strikes in the Aid menu have their sword icon again, instead of an empty box.
- A creature that carries nothing has no Inventory tab.
- Grab an Edge and Arrest a Fall ask whether to roll Acrobatics or Reflex.
- Attacks are named by their penalty everywhere: No penalty, MAP −5, MAP −10 (−4 and −8 for agile weapons).
- Ready for translation: distances, the creature card's AC and large sums follow the language, and translated spell ranges and healing potions are recognised. The README says how to add a language.
- The target beside End turn is a button that opens its creature card, instead of showing the distance and AC.
- The GM sees which creatures' names are hidden from the players, in the initiative tracker and on the creature card.
- Reactions are only in the panel beside the bar, no longer in the Actions or Abilities tab as well, and show how many uses are left.

## 0.2.5

- "Health states" in the settings lets the GM change the words players see instead of hit points, such as Bloodied, and the percentage each one starts at. States can be added and removed, and the colour and ring follow the percentage.

## 0.2.4

- Drag the grip beside the dock's handle to make the dock bigger or smaller. Double-click it for the normal size.
- An open tab can be made wider or narrower by its sides and top corners, as well as taller by its top edge. Double-click an edge to put it back.
- The Skills tab lists each skill's actions one to a line, in narrower columns. A character's untrained skills come last, dimmed, and one button hides them for good.
- "Colours" in the settings has a plain grey look, Charcoal, beside the blue-grey Slate.
- With "Dock: pictures only", pointing at a slot now shows its cost, its bonus and the roll needed. A slot without a description also says why it can't be used and what a click does.
- The info card, the dice tray and a creature's card keep clear of a dock that was made bigger.

## 0.2.3

- The Inventory tab shows everything carried, by where it is: held, worn, consumables, carried, each container, dropped. Click an item to hold, wear, stow or drop it (right-click a consumable, as a click uses it); on your turn in a fight that takes its actions. Invest with the gem, type a quantity, and see coins, Bulk and invested items on top.
- A weapon on the bar shows its next attack's bonus and the roll needed, and a click or its number key rolls it. Right-click lists the other attacks.
- Right-click on any slot opens a menu with "Remove from the bar" instead of emptying it at once.
- The roll needed is coloured by its odds: green for 11+ or lower, amber for 12+ to 16+, red for 17+ and up.
- The dice tray no longer covers End turn: it stands above the dock while both are in the same corner.
- The condition picker shows what the creature has, with − and + beside it, and stays open while you change several.
- Type hit points as you would say them: 12 is damage, +12 heals, =40 sets. It now also works for a character with no token on the scene.
- The dock, the tracker and the party frames work by keyboard: Alt+D goes to the dock, then the tracker, then the party frames. Tab moves, Enter or Space clicks, Escape leaves. Lists and menus take the arrow keys.
- Pointing at a creature in the tracker or the party frames lights its token on the map.
- The tracker and the party frames take the same clicks, and their tooltips say which: click shows, Shift+click targets, double-click opens a sheet you own.
- "You're next" on the dock while the creature before you acts.
- The dock is much smaller, with text of the same size: its slots are square pictures with the cost and the roll needed on them, and the name on hover. A slot whose picture doesn't tell it apart has its name over it. "Dock: names on the bar" in the settings brings the larger slots back.
- The tabs stand on the dock's top edge. They open in a panel above them, only as tall as they need, and close once you use something from them. A roll you call off leaves the tab open. "Dock: close a tab after using something" in the settings turns that off.
- Each kind of thing has its colour, the same on its tab, its panel and its slots. The turn line is gold on your turn and red while dying, and the light behind the portrait follows the hit points.
- "Dock: pictures only" keeps the dock small, with two rows of slots instead of one long one.
- With PF2e Combater counting, the GM can use a creature's reaction or give it back on anyone's turn. Right-click the reaction to give it back.
- A reaction that can't be used yet, or that a condition blocks, no longer reads "Reaction used". Hover over the reaction for the reason.
- All hover texts use Foundry's tooltips instead of the browser's, one at a time, and pressing a button closes its tooltip.
- The Inventory tab fits three things to a row, with each place's name above them, and no longer offers to add gear to PF2e Combater's plan.
- Folded, the dock shows your reactions by name all the time, not only on hover.
- Find (Ctrl+K) lists each strike once. Pick it to choose the 1st, 2nd or 3rd attack, its damage, or to draw, drop or sheathe it, starting on your next attack. Esc goes back.
- The party's secret checks can use a DC by level: "Lvl" beside the DC lists every level, easier or harder, with the party's level marked.
- A creature's card shows players its state in a word, such as Scratched, without a health bar.
- A bar nobody has arranged no longer starts with Stride and Step. They are still in the Actions tab, to use or to drag onto the bar.
- Before a fight starts, the tracker shows just the initiative number under each name.
- The dock's info card opens beside the dock instead of over the map, so the ranges it shows there stay in view. "Dock: where the info card opens" in the settings picks the left, the right or above the button as before. The card stays open while the pointer is on its way to it, to scroll it or use its links.
- In a fight the Exploration tab is gone, and Find leaves out its activities.
- AC is level with the saves beside it.
- The dock, the tracker and the party frames redraw only when something in them changed, and damage is worked out only while the Strikes tab is open.
- The GM can show a creature's portrait or token image to the players: right-click the portrait on the dock. Its name goes with it only if the players may know it.
- Conditions and effects are on the turn line, and effects show the time they have left: rounds in a fight, with the last one in amber. Hero points moved up beside the hit points.
- A condition added for a set time shows once, with its time, instead of as two icons.
- Quickened gives its extra action.
- Stunned or slowed at the start of a turn, the dock says how many actions that takes.
- Folded, the dock shows wounded and doomed.
- Long names are split with a hyphen or end in "…" instead of breaking anywhere.
- Menus, the hover card, search, the hit point box and the dice tray use the dock's own colours and larger text.
- The tracker and party frames no longer jump when you drag them after making them bigger or smaller.
- A two-handed weapon is drawn in both hands, and a weapon on the ground or in a container is picked up or taken out first. Until it is ready, its slot never rolls an attack.
- Closing the roll window of an action such as Trip or Demoralize no longer spends the action or raises the attack penalty.
- Scrolls and wands cost what their spell does, and their spell attacks count towards the attack penalty.
- The roll needed counts flanking for melee attacks only.
- Hazards count towards an encounter's threat.
- A number you are typing (shield hit points, a quantity, the party's DC) no longer disappears when something changes.
- The tracker always shows the reaction of creatures you run, crossed out once it is used. Before, you had to point at them.
- Elemental Blasts are with the strikes, from afar and from near, with their damage type and one or two actions. They go on the bar and into the search, and cost their actions. Without a kinetic aura the dock offers Channel Elements.
- Rituals are in the Spells tab.
- Mythic characters have their mythic points where others have hero points.
- Familiars have a dock: abilities, skills, saves and hit points. Yours is one click away from your character.
- An eidolon shares its summoner's actions, reaction and attack penalty. Animal companions, summoned creatures and familiars have two actions of their own in their master's turn. For a companion or an eidolon, that is the character in the encounter that the same player runs.
- With two encounters running, an attack no longer goes missing from the attack penalty.
- An aura such as Channel Elements is no longer marked "Too far".
- A weapon's other uses and a spell's area are named properly instead of showing a system code.
- Innate spells show their uses left, and innate cantrips are no longer marked as spent.
- NPC attacks that ignore the multiple attack penalty no longer raise it.
- Panels you moved stay on screen when the window gets smaller.
- A macro that can't be dropped or run says why.
- Pressing Ctrl+K twice opens one search box, and its arrow keys scroll the list.
- A party member out of your sight is no longer called "not on this scene", and "Hide from players" on the creature card says that it is about the tracker.
- Players can't find or target creatures out of their sight from the tracker, or read the level, rarity and hidden traits of unidentified items. The dice tray keeps blind rolls to the GM.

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
