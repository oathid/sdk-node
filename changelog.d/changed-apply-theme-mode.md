- Without a mode, `applyTheme` of `@oathid/theme` uses the mode of the target
  (`colorMode`). Thus the light colors of a theme do not apply in the dark mode. It also
  removes the properties of an earlier call on the same target that it does not set again.
