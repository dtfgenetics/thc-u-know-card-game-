import type { Card } from '@thc-u-know/shared';
import { manifestEntry } from '@thc-u-know/shared';
import { cardBackArt, visualAssetForCard } from '../assets/cardVisualAssets';

type Props = {
  card?: Card;
  hidden?: boolean;
  disabled?: boolean;
  playable?: boolean;
  disabledReason?: string;
  zone?: 'hand' | 'discard';
  onClick?: (card: Card) => void;
};

function cornerPip(card: Card): string {
  if (card.kind === 'number') return String(card.value ?? '');
  const pips: Partial<Record<Card['kind'], string>> = {
    'couch-lock': '⊘',
    'puff-puff-pass-back': '⇄',
    'pack-two': '+2',
    'hotbox-plus-four': '+4',
    'strain-switch': '✦',
    'dealer-choice': '★',
    'mystery-nug': '?',
    munchies: '◈',
    paranoia: '◉',
    rotation: '↻',
    'tolerance-break': 'II',
    bogart: '+1',
    'pass-the-tray': '⇒',
    'smoke-sesh': '⇶',
    'greener-side': '↕'
  };
  return pips[card.kind] ?? '★';
}

function strainShortLabel(color: Card['color']): string {
  if (color === 'black') return 'WILD';
  return color.toUpperCase();
}

export function ThcCard({
  card,
  hidden = false,
  disabled = false,
  playable,
  disabledReason,
  zone,
  onClick
}: Props) {
  if (hidden || !card) {
    return (
      <div className="card card-back" aria-label="Hidden THC U Know card">
        <img className="card-art" src={cardBackArt()} alt="THC U Know card back" />
        <span className="card-back-title">THC U Know</span>
      </div>
    );
  }

  const playabilityClass = playable === undefined ? '' : playable ? ' is-playable' : ' is-blocked';
  const isNumber = card.kind === 'number';
  const effectText = card.kind === 'number' ? undefined : manifestEntry(card.kind).effect;
  const accessibleLabel = [card.label, effectText, disabledReason].filter(Boolean).join('. ');
  const pip = cornerPip(card);
  const ptsLabel = `${card.points} pt${card.points === 1 ? '' : 's'}`;

  return (
    <button
      className={`card card-${card.color}${isNumber ? ' is-number' : ' is-action'}${playabilityClass}`}
      type="button"
      disabled={disabled || !onClick}
      aria-label={accessibleLabel}
      data-card-id={card.id}
      data-card-kind={card.kind}
      data-card-color={card.color}
      data-card-value={card.value}
      data-card-zone={zone}
      data-card-playable={playable === undefined ? undefined : String(playable)}
      onClick={() => onClick?.(card)}
      title={accessibleLabel}
    >
      <img className="card-art" src={visualAssetForCard(card)} alt="" aria-hidden="true" />
      <div className="card-top-row">
        <span className="card-pip" aria-hidden="true">{pip}</span>
        <span className="card-label">{strainShortLabel(card.color)}</span>
      </div>
      <div className="card-center">
        <strong className={`card-value${isNumber ? ' is-numeral' : ' is-title'}`}>{isNumber ? card.value : card.label}</strong>
        {isNumber && <span className="card-subtitle">{card.label}</span>}
        {effectText && zone === 'hand' && <span className="card-effect">{effectText}</span>}
      </div>
      <div className="card-bottom-row">
        <span className="card-footer">{ptsLabel}</span>
        <span className="card-pip card-pip-bottom" aria-hidden="true">{pip}</span>
      </div>
    </button>
  );
}
