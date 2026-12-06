const { createElement: h, useEffect, useRef } = window.React;

export function Dialog({ title, busy, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return h('dialog', {
    ref,
    className: 'dialog card',
    'aria-labelledby': 'dialog-title',
    onCancel: (event) => {
      event.preventDefault();
      if (!busy) onClose();
    },
  },
  h('div', { className: 'section-heading' },
    h('h2', { id: 'dialog-title' }, title),
    h('button', { type: 'button', disabled: busy, onClick: onClose, 'aria-label': 'Đóng' }, '×')
  ),
  children);
}
