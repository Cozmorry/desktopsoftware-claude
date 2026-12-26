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
    project: 'Original idea',
    by: 'phenomenal911',
    url: 'https://github.com/phenomenal911',
    note: 'The concept this app started from. Thank you, phenomenal911.',
  },
];
