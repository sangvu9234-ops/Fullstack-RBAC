const h = window.React.createElement;

export function selectField(label, value, options, onChange, disabled = false) {
  return h('label', null, label,
    h('select', { value, disabled, onChange: (event) => onChange(event.target.value) },
      options.map(([key, name]) => h('option', { key, value: key }, name))
    )
  );
}

export function Pagination({ meta, itemLabel, onPage, onLimit }) {
  const { page, limit, totalItems, totalPages } = meta;
  return h('div', { className: 'pagination' },
    selectField('Dòng mỗi trang', limit, [5, 10, 20].map((size) => [size, String(size)]),
      (value) => onLimit(Number(value))),
    h('span', null, 'Tổng ', totalItems, ' ', itemLabel),
    h('div', { className: 'actions' },
      h('button', { type: 'button', disabled: page <= 1, onClick: () => onPage(page - 1) }, 'Trước'),
      h('span', null, 'Trang ', page, '/', Math.max(1, totalPages)),
      h('button', { type: 'button', disabled: page >= totalPages, onClick: () => onPage(page + 1) }, 'Sau')
    )
  );
}
