export function parseListQuery(query, { searchFields, sortFields, defaultSort }) {
  const { q, sort = defaultSort } = query;
  const details = [];
  const filter = {};

  if (q !== undefined) {
    const term = typeof q === 'string' ? q.trim() : '';
    if (term.length < 2) {
      invalid('q', 'Từ khóa cần có ít nhất 2 ký tự.');
    } else {
      const escaped = term.replace(/[.*+?^{}()|[\]\\$]/g, '\\$&');
      filter.$or = searchFields.map((field) => ({ [field]: { $regex: escaped, $options: 'i' } }));
    }
  }

  const sortField = typeof sort === 'string' ? sort.replace(/^-/, '') : '';
  if (!sortFields.includes(sortField)) {
    invalid('sort', 'Trường sắp xếp hợp lệ: ' + sortFields.join(', ') + '.');
  }
  const direction = typeof sort === 'string' && sort.startsWith('-') ? -1 : 1;

  const page = readInteger(query.page, 1);
  const limit = readInteger(query.limit, 10);
  const offset = (page - 1) * limit;
  if (!Number.isSafeInteger(page) || page < 1) {
    invalid('page', 'Số trang phải là số nguyên dương.');
  } else if (Number.isSafeInteger(limit) && limit >= 1 && limit <= 100 && !Number.isSafeInteger(offset)) {
    invalid('page', 'Số trang vượt phạm vi hỗ trợ.');
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    invalid('limit', 'Số bản ghi mỗi trang phải từ 1 đến 100.');
  }

  return { details, filter, sort: { [sortField]: direction, _id: direction }, page, limit, offset };

  function invalid(field, message) {
    details.push({ field, issue: 'INVALID_VALUE', message });
  }
}

function readInteger(value, fallback) {
  if (value === undefined) return fallback;
  return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
}
