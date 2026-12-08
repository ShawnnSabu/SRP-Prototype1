import React from 'react';
import Illustration from './Illustration.jsx';

export default function ObjectCard({
  option,
  variant = 'photo',
  highlight = false,
  dim = false,
  selected = false,
  showKey = false,
  onPick,
  innerRef,
  className = '',
}) {
  const { item, position, key } = option;
  const posClass = `pos-${position.replace('_', '-')}`;
  return (
    <div
      ref={innerRef}
      className={`object-card ${posClass} ${highlight ? 'is-highlight' : ''} ${
        dim ? 'is-dim' : ''
      } ${selected ? 'is-selected' : ''} ${className}`}
      onClick={onPick}
      role="button"
      tabIndex={-1}
      data-key={key}
    >
      {showKey && <span className="key-badge">{key}</span>}
      <div className="art">
        <Illustration id={item.id} variant={variant} title={item.en} />
      </div>
      <div className="labels">
        <div className="ml-label">{item.ml}</div>
        <div className="en-label">{item.en}</div>
      </div>
    </div>
  );
}
