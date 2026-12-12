[![Latest Version](https://img.shields.io/github/v/release/roi007leaf/pf2e-docker?display_name=tag&sort=semver&label=Latest%20Version)](https://github.com/roi007leaf/pf2e-docker/releases/latest)

[![GitHub all releases](https://img.shields.io/github/downloads/roi007leaf/pf2e-docker/total)](https://github.com/roi007leaf/pf2e-docker/releases)

[![Forge Installs](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&suffix=%25&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Fpf2e-docker)](https://forge-vtt.com/bazaar)

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/roileaf)
[![Patreon](https://c5.patreon.com/external/logo/become_a_patron_button.png)](https://www.patreon.com/roileaf)

# PF2e Docker

A HUD for Pathfinder Second Edition and Starfinder Second Edition in Foundry VTT v14. One dock at the bottom of the screen holds everything you need on your turn. Around the map are an initiative tracker, a card for each creature, party frames, a clock and a dice tray.

![The dock with the Strikes tab open](https://raw.githubusercontent.com/wiki/roileaf/pf2e-docker/images/1-dock-strikes.png)

**[Read the wiki](https://github.com/roileaf/pf2e-docker/wiki)** for how everything works.

## Install

In Foundry, open **Add-on Modules → Install Module** and paste this into **Manifest URL**:

```
https://raw.githubusercontent.com/roileaf/pf2e-docker/main/module.json
```

Needs Foundry VTT v14 and the PF2e system 8.5 or newer.

Then follow [Getting started](https://github.com/roileaf/pf2e-docker/wiki/Getting-Started) to play your first turn.

## What you get

- **[The dock](https://github.com/roileaf/pf2e-docker/wiki/The-Dock):** strikes, spells, skills, gear, actions, hit points and conditions, with a bar for what you use most. It counts your actions and your multiple attack penalty.
- **[Around the map](https://github.com/roileaf/pf2e-docker/wiki/Around-the-Map):** an initiative tracker, a card for any creature you click, party frames, a clock and dice.
- **[For GMs](https://github.com/roileaf/pf2e-docker/wiki/For-GMs):** encounter difficulty and XP, secret checks for the whole party, showing images, passing time.
- **[Other modules](https://github.com/roileaf/pf2e-docker/wiki/Other-Modules):** works with PF2e Combater, PF2e Visioner, PF2e Guarder, Range Finder and more. None of them are needed.

Every part can be turned off in the [settings](https://github.com/roileaf/pf2e-docker/wiki/Settings). Keys and clicks are on [one page](https://github.com/roileaf/pf2e-docker/wiki/Keyboard-and-Mouse).

## Translating

1. Copy `lang/en.json` to a file named after your language, such as `lang/fr.json`, and translate the texts on the right of each colon. Leave the names on the left and anything in braces, such as `{name}`, as they are.
2. Add the file to `languages` in `module.json`: `{ "lang": "fr", "name": "Français", "path": "lang/fr.json" }`.
3. Open a pull request.

`FeetWords` and `TouchWords` aren't shown: they list the words translated spells use for their range, separated by commas. Anything left out stays in English. Skills, conditions and other rules terms come from the PF2e system in your language.

## Feedback

If something looks wrong, try [Questions and problems](https://github.com/roileaf/pf2e-docker/wiki/Questions-and-Problems) first. Report bugs and ideas in [Issues](https://github.com/roileaf/pf2e-docker/issues). Changes are in the [changelog](CHANGELOG.md).

## License

GPL-3.0. The action glyphs come from the PF2e system's own font.
