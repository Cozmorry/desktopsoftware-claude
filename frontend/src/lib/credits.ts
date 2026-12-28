export interface Credit {
  /** The project, or what the person did when there is no project to name. */
  project: string;
  by: string;
  url: `https://github.com/${string}`;
  /** What it does in this app, and our thanks. */
  note: string;
  license?: string;
}

/**
 * The people whose work this app builds on. Every GitHub project used here gets
 * an entry, and one in README.md and THIRD_PARTY_NOTICES.md too (the test checks).
 */
export const CREDITS: Credit[] = [
  {
    project: 'Smooth',
    by: 'fursonek',
    url: 'https://github.com/fursonek/smooth',
    note: 'The widgets and their smooth motion. Thank you, fursonek, for making the source public.',
    license: 'GPL-3.0',
  },
  {
    project: 'Win11Debloat',
    by: 'Raphire',
    url: 'https://github.com/Raphire/Win11Debloat',
    note: 'The list of tweaks and apps in Debloat is based on it. Thank you, Raphire.',
    license: 'MIT',
  },
  {
    project: 'winget-pkgs',
    by: 'Microsoft',
    url: 'https://github.com/microsoft/winget-pkgs',
    note: 'The list of versions behind Program updates. Thank you to everyone who keeps it current.',
    license: 'MIT',
  },
  {
    project: 'mouse-protocol',
    by: 'OpenMouse-Project',
    url: 'https://github.com/OpenMouse-Project/mouse-protocol',
    note: 'The USB numbers by which makers of mice are recognised were looked up there. Thank you.',
  },
  {
    project: 'BatteryHub',
    by: 'ferloom',
    url: 'https://github.com/ferloom/Wireless-Device-Battery-Monitor',
    note: 'How wireless mice, headsets and controllers are asked for their battery. Thank you, ferloom, and everyone who tested their devices.',
    license: 'GPL-3.0',
  },
  {
    project: 'Rainmeter',
    by: 'Rainmeter Team',
    url: 'https://github.com/rainmeter/rainmeter',
    note: 'How desktop widgets stay where they are when Windows shows the desktop was learned from it. No code is used. Thank you to everyone who works on it.',
    license: 'GPL-2.0',
  },
  {
    project: 'ATK Control',
    by: 'NasirA1991',
    url: 'https://github.com/NasirA1991/atk-control',
    note: 'The names of the ATK, VXE and VGN mice are from its list. Thank you, NasirA1991.',
    license: 'MIT',
  },
  {
    project: 'Alt+Tab Flip 3D',
    by: 'caliberda',
    url: 'https://github.com/ramensoftware/windhawk-mods/blob/main/mods/alt-tab-flip-3d.wh.cpp',
    note: 'The look and the proportions of Flip 3D and Cover flow in the window switcher follow this mod for Windhawk. Thank you, caliberda.',
    license: 'MIT',
  },
  {
    project: 'NvAPIWrapper',
    by: 'falahati',
    url: 'https://github.com/falahati/NvAPIWrapper',
    note: 'Display colours reaches NVIDIA digital vibrance and hue with the numbers and layouts documented there. No code is used. Thank you, falahati.',
    license: 'LGPL-3.0',
  },
  {
    project: 'AMD Display Library',
    by: 'AMD (GPUOpen)',
    url: 'https://github.com/GPUOpen-LibrariesAndSDKs/display-library',
    note: 'Display colours reaches AMD saturation and hue as this SDK describes them. Thank you, AMD.',
    license: 'MIT',
  },
  {
    project: 'Idea: device batteries',
    by: 'piotr-krupa',
    url: 'https://github.com/piotr-krupa',
    note: 'Proposed them for Smooth (808). Thank you, piotr-krupa.',
  },
  {
    project: 'Ideas: shadow controls and notification island',
    by: 'ChamathSadaru',
    url: 'https://github.com/ChamathSadaru',
    note: 'Proposed both for Smooth (840 and 865). Thank you, ChamathSadaru.',
  },
  {
    project: 'Dynamic island at the top',
    by: 'dayumcodes',
    url: 'https://github.com/fursonek/smooth/pull/45',
    note: 'How the glass of the widgets hangs from the edge of the screen is from this proposal for Smooth. Thank you, dayumcodes.',
    license: 'GPL-3.0',
  },
  {
    project: 'Original idea',
    by: 'phenomenal911',
    url: 'https://github.com/phenomenal911',
    note: 'The concept this app started from. Thank you, phenomenal911.',
  },
];
