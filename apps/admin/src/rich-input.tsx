import { useEffect, useRef } from 'react';
export function RichInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value && document.activeElement !== ref.current)
      ref.current.innerHTML = value;
  }, [value]);
  return (
    <div className="rich-input">
      <div>
        {[
          ['bold', '粗體'],
          ['italic', '斜體'],
          ['insertUnorderedList', '項目'],
        ].map(([cmd, label]) => (
          <button
            type="button"
            key={cmd}
            onMouseDown={(e) => {
              e.preventDefault();
              ref.current?.focus();
              document.execCommand(cmd);
              if (ref.current) onChange(ref.current.innerHTML);
            }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            ref.current?.focus();
            document.execCommand('formatBlock', false, 'h2');
            if (ref.current) onChange(ref.current.innerHTML);
          }}
        >
          標題
        </button>
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-label="格式化內文"
        onInput={(e) => onChange(e.currentTarget.innerHTML)}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
        }}
      />
    </div>
  );
}
