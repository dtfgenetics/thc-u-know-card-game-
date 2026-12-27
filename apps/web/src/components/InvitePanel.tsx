import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { copyText, shareInvite as shareInviteWithFallback } from '../browserExperience';

type Props = {
  code: string;
};

export function InvitePanel({ code }: Props) {
  const inviteUrl = `${window.location.origin}${window.location.pathname}?join=${code}`;
  const discordText = `/thc-u-know-join code:${code}`;
  const [status, setStatus] = useState('');

  async function copy(value: string, label: string) {
    const copied = await copyText(value);
    setStatus(copied ? `${label} copied.` : 'Copy failed. Share the QR code or select the session code manually.');
  }

  async function shareInvite() {
    const result = await shareInviteWithFallback({
      title: 'THC U Know',
      text: `Join my THC U Know Smoke Circle. Code: ${code}`,
      url: inviteUrl
    });

    if (result === 'shared') {
      setStatus('Invite shared.');
      return;
    }
    if (result === 'copied') {
      setStatus('Sharing was unavailable, so the invite link was copied instead.');
      return;
    }
    if (result === 'manual') {
      setStatus('Sharing and copy are unavailable. Use the QR code or select the session code manually.');
    }
  }

  return (
    <section className="panel invite-panel">
      <div className="panel-heading">
        <h2>Invite Players</h2>
        <p className="panel-subtitle">Share this code or scan the QR from a phone to join instantly.</p>
      </div>
      <div className="invite-top">
        <div className="qr-frame">
          <QRCodeSVG value={inviteUrl} size={124} bgColor="#ffffff" fgColor="#0b1f12" aria-label="QR code for the THC U Know invite link" />
        </div>
        <div className="invite-code-block">
          <span className="code-caption">Room Code</span>
          <p className="session-code" aria-label={`Session code ${code}`}>{code}</p>
          <button className="btn-primary btn-block" type="button" onClick={shareInvite}>Share Invite</button>
        </div>
      </div>
      <div className="invite-actions">
        <button className="btn-secondary" type="button" onClick={() => copy(inviteUrl, 'Invite link')}>Copy Invite Link</button>
        <button className="btn-secondary" type="button" onClick={() => copy(code, 'Session code')}>Copy Session Code</button>
        <button className="btn-secondary" type="button" onClick={() => copy(discordText, 'Discord invite command')}>Copy Discord Invite</button>
      </div>
      <p className={`invite-status${status ? ' is-visible' : ''}`} role="status" aria-live="polite">{status}</p>
    </section>
  );
}
