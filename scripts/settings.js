import { I18N, MODULE_ID } from "./constants.js";

// Each part has a world switch (the GM turns it off for everyone) and, where it makes sense,
// a client switch (a player hides it for themselves). Everything is on by default.
const SETTINGS = {
  dockEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  dockShow: { scope: "client", type: Boolean, default: true },
  dockScale: { scope: "client", type: Number, default: 1, range: { min: 0.7, max: 1.4, step: 0.05 } },
  dockHideHotbar: { scope: "client", type: Boolean, default: true },
  dockHotbar: { scope: "client", type: Boolean, default: true },
  statScaleEnabled: { scope: "world", type: Boolean, default: true },
  statScaleShow: { scope: "client", type: Boolean, default: true },
  ribbonEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  ribbonShow: { scope: "client", type: Boolean, default: true },
  partyEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  partyShow: { scope: "client", type: Boolean, default: true },
  targetCardEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  targetCardShow: { scope: "client", type: Boolean, default: true },
  clockEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  clockShow: { scope: "client", type: Boolean, default: true },
  diceEnabled: { scope: "world", type: Boolean, default: true, requiresReload: true },
  diceShow: { scope: "client", type: Boolean, default: true },
  actionTracker: { scope: "world", type: Boolean, default: true },
  actionAutoSpend: { scope: "client", type: Boolean, default: true },
};

export function registerSettings(onChange) {
  for (const [key, config] of Object.entries(SETTINGS)) {
    game.settings.register(MODULE_ID, key, {
      name: `${I18N}.Settings.${key}.Name`,
      hint: `${I18N}.Settings.${key}.Hint`,
      config: true,
      onChange: () => onChange?.(key),
      ...config,
    });
  }
}

export function setting(key) {
  try {
    return game.settings.get(MODULE_ID, key);
  } catch {
    return SETTINGS[key]?.default;
  }
}
