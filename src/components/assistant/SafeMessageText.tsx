import React from 'react';

/**
 * Renders assistant text safely as pure React elements (no raw HTML injection).
 * Supports **bold**, bullet lists, numbered lines, and markdown headings.
 */
function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#18181B] dark:text-[#F3EFE8]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function SafeMessageText({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="list-disc pl-5 space-y-1.5 my-2.5">
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-7">
            {renderInline(item)}
          </li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`l${index}`);
      return;
    }

    if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
      flushList(`l${index}`);
      const text = line.replace(/^#{1,3}\s+/, '');
      blocks.push(
        <h4
          key={`h-${index}`}
          className="font-semibold text-base tracking-tight text-[#18181B] dark:text-[#F3EFE8] mt-4 mb-1.5"
        >
          {renderInline(text)}
        </h4>,
      );
      return;
    }

    if (/^[-*]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*]\s+/, ''));
      return;
    }

    flushList(`l${index}`);
    blocks.push(
      <p key={`p-${index}`} className="leading-7 my-2">
        {renderInline(line)}
      </p>,
    );
  });

  flushList('end');

  return <div className="text-[15px] break-words tabular-nums">{blocks}</div>;
}
