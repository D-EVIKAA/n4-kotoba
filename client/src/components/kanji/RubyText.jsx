import React from 'react';

/**
 * Renders Japanese text with <ruby> furigana annotations cleanly.
 * Accepts parts array: [{ t: '東', rt: 'とう' }, { t: '京', rt: 'きょう' }, { t: 'へ' }]
 */
export default function RubyText({ parts = [], className = '', size = 'md' }) {
  if (!Array.isArray(parts) || parts.length === 0) return null;
  return (
    <span className={`kanji-ruby-text size-${size} ${className}`} lang="ja">
      {parts.map((part, idx) =>
        part.rt ? (
          <ruby key={idx} className="kanji-ruby">
            {part.t}
            <rp>(</rp>
            <rt>{part.rt}</rt>
            <rp>)</rp>
          </ruby>
        ) : (
          <span key={idx}>{part.t}</span>
        )
      )}
    </span>
  );
}
