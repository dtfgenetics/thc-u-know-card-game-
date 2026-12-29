import type { CardKind, GameMode } from '../types.js';

export type CardManifestEntry = {
  kind: Exclude<CardKind, 'number'>;
  label: string;
  deckGroup: 'classic-color-action' | 'classic-wild' | 'party-wild';
  points: number;
  copies: Partial<Record<GameMode, number>>;
  needsChosenColor: boolean;
  needsTarget: boolean;
  effect: string;
};

export const numberCardRules = {
  values: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  zeroCopiesPerColor: 0,
  nonZeroCopiesPerColor: 2,
  points: 'face value'
} as const;

export const cardManifest: CardManifestEntry[] = [
  {
    kind: 'couch-lock',
    label: 'Couch Lock',
    deckGroup: 'classic-color-action',
    points: 20,
    copies: { classic: 2, party: 2, 'fast-sesh': 2, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: false,
    effect: 'Skip the next player.'
  },
  {
    kind: 'puff-puff-pass-back',
    label: 'Pass It Back',
    deckGroup: 'classic-color-action',
    points: 20,
    copies: { classic: 2, party: 2, 'fast-sesh': 2, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: false,
    effect: 'Reverse turn order. Skips in 2-player.'
  },
  {
    kind: 'pack-two',
    label: 'Cottonmouth',
    deckGroup: 'classic-color-action',
    points: 20,
    copies: { classic: 2, party: 2, 'fast-sesh': 2, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: false,
    effect: 'Next player draws 2 from the Stash.'
  },
  {
    kind: 'strain-switch',
    label: 'Strain Swap',
    deckGroup: 'classic-wild',
    points: 50,
    copies: { classic: 4, party: 4, 'fast-sesh': 4, 'no-mercy': 4 },
    needsChosenColor: true,
    needsTarget: false,
    effect: 'Choose the active strain color.'
  },
  {
    kind: 'hotbox-plus-four',
    label: 'Greenout',
    deckGroup: 'classic-wild',
    points: 50,
    copies: { classic: 4, party: 4, 'fast-sesh': 4, 'no-mercy': 4 },
    needsChosenColor: true,
    needsTarget: false,
    effect: 'Pick a strain. Next player draws 4.'
  },
  {
    kind: 'dealer-choice',
    label: "Dealer's Choice",
    deckGroup: 'classic-wild',
    points: 50,
    copies: { classic: 2, party: 2, 'fast-sesh': 2, 'no-mercy': 2 },
    needsChosenColor: true,
    needsTarget: false,
    effect: 'Choose the active strain color.'
  },
  {
    kind: 'mystery-nug',
    label: 'Mystery Nug',
    deckGroup: 'classic-wild',
    points: 50,
    copies: { classic: 2, party: 2, 'fast-sesh': 2, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: false,
    effect: 'Reveal and play the top Stash card.'
  },
  {
    kind: 'munchies',
    label: 'Munchies',
    deckGroup: 'party-wild',
    points: 50,
    copies: { party: 1, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: false,
    effect: 'Party wild: next player draws 2.'
  },
  {
    kind: 'paranoia',
    label: 'Paranoia',
    deckGroup: 'party-wild',
    points: 50,
    copies: { party: 1, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: false,
    effect: 'Party wild: skip next player.'
  },
  {
    kind: 'rotation',
    label: 'Rotation',
    deckGroup: 'party-wild',
    points: 50,
    copies: { party: 1, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: false,
    effect: 'Party wild: reverse turn order.'
  },
  {
    kind: 'tolerance-break',
    label: 'Tolerance Break',
    deckGroup: 'party-wild',
    points: 50,
    copies: { party: 1, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: false,
    effect: 'Clears pending draw and ends turn.'
  },
  {
    kind: 'bogart',
    label: 'Bogart',
    deckGroup: 'party-wild',
    points: 50,
    copies: { party: 1, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: true,
    effect: 'Target draws 1 (next if none).'
  },
  {
    kind: 'pass-the-tray',
    label: 'Pass the Tray',
    deckGroup: 'party-wild',
    points: 50,
    copies: { party: 1, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: false,
    effect: 'Everyone passes 1 card in order.'
  },
  {
    kind: 'smoke-sesh',
    label: 'Smoke Sesh',
    deckGroup: 'party-wild',
    points: 50,
    copies: { party: 1, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: false,
    effect: 'Every other player draws 1 card.'
  },
  {
    kind: 'greener-side',
    label: 'Greener Side',
    deckGroup: 'party-wild',
    points: 50,
    copies: { party: 1, 'no-mercy': 2 },
    needsChosenColor: false,
    needsTarget: true,
    effect: 'Swap hands (next if none).'
  }
];

export function manifestEntry(kind: Exclude<CardKind, 'number'>): CardManifestEntry {
  const entry = cardManifest.find(item => item.kind === kind);
  if (!entry) throw new Error(`Missing card manifest entry for ${kind}`);
  return entry;
}

export function copiesForMode(entry: CardManifestEntry, mode: GameMode): number {
  return entry.copies[mode] ?? 0;
}
