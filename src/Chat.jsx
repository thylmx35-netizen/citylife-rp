import React, { useEffect, useRef, useState } from 'react';

export default function Chat({ networkRef }) {
  const [lines, setLines] = useState([]);
  const [text, setText] = useState('');
  const input = useRef(null);

  useEffect(() => {
    const onChat = (e) => setLines((old) => [...old.slice(-7), e.detail]);
    const onKey = (e) => {
      if (e.code !== 'KeyT' || e.repeat || e.target.closest?.('input')) return;
      e.preventDefault();
      document.exitPointerLock?.();
      input.current?.focus();
    };
    window.addEventListener('citylife-chat', onChat);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('citylife-chat', onChat); window.removeEventListener('keydown', onKey); };
  }, []);

  const send = (e) => {
    e.preventDefault();
    const socket = networkRef.current.socket;
    if (text.trim() && socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'chat', text }));
      setText('');
    }
    input.current.blur();
  };

  if (!networkRef.current.socket) return null;
  return (
    <form className="chat" onSubmit={send}>
      <div aria-live="polite">{lines.map((line, i) => <p key={i}><b>{line.name}:</b> {line.text}</p>)}</div>
      <input ref={input} value={text} maxLength={200} placeholder="Sohbet için T" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); input.current.blur(); } }} />
    </form>
  );
}
